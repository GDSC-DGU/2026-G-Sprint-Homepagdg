package com.gdgocdgu.homepage.recruit.criteria;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** 에뮬레이터에서 기준 버전 생성 트랜잭션과 needsRescore 집계를 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest
class FirestoreCriteriaRepositoryTest {

    @Autowired
    FirestoreCriteriaRepository repository;
    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
    }

    @Test
    @SuppressWarnings("unchecked")
    void 기준이_없던_회차는_버전_1을_만든다() {
        DocumentReference recruitment = saveRecruitment("rct_5", null, 1);
        saveForm(recruitment, 1, "q1", "q2");

        int version = repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1", "q2")), "test-member");

        assertThat(version).isEqualTo(1);
        DocumentSnapshot saved = get(recruitment.collection("criteriaVersions").document("1"));
        assertThat(saved.getLong("version")).isEqualTo(1);
        assertThat(saved.getTimestamp("createdAt")).isNotNull();
        assertThat(saved.getString("createdBy")).isEqualTo("test-member");
        List<?> items = (List<?>) saved.get("items");
        assertThat(items).hasSize(1);
        assertThat((Map<String, Object>) items.getFirst()).containsEntry("itemId", "a").containsEntry("weight", 100L)
                .containsEntry("questionIds", List.of("q1", "q2"));
        assertThat(get(recruitment).getLong("currentCriteriaVersion")).isEqualTo(1);
    }

    @Test
    void 기존_버전_N이_있으면_N_더하기_1을_만들고_이전_버전은_그대로다() {
        DocumentReference recruitment = saveRecruitment("rct_5", 4, 1);
        saveForm(recruitment, 1, "q1");
        FirestoreFutures.await(recruitment.collection("criteriaVersions").document("4").set(Map.of("version", 4)));

        int version = repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member");

        assertThat(version).isEqualTo(5);
        assertThat(get(recruitment).getLong("currentCriteriaVersion")).isEqualTo(5);
        assertThat(get(recruitment.collection("criteriaVersions").document("4")).getLong("version")).isEqualTo(4);
        assertThat(get(recruitment.collection("criteriaVersions").document("5")).exists()).isTrue();
    }

    @Test
    void 새_버전_문서가_이미_있으면_덮어쓰지_않고_실패하며_현재_버전도_그대로다() {
        DocumentReference recruitment = saveRecruitment("rct_5", 1, 1);
        saveForm(recruitment, 1, "q1");
        FirestoreFutures.await(recruitment.collection("criteriaVersions").document("2")
                .set(Map.of("version", 2, "marker", "existing")));

        assertThatThrownBy(() -> repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member"))
                .isInstanceOf(IllegalStateException.class);

        assertThat(get(recruitment.collection("criteriaVersions").document("2")).getString("marker"))
                .isEqualTo("existing");
        assertThat(get(recruitment).getLong("currentCriteriaVersion")).isEqualTo(1);
    }

    @Test
    void 없는_회차는_404_NOT_FOUND다() {
        assertThatThrownBy(() -> repository.saveNewVersion("rct_404", List.of(item("a", 100, "q1")), "test-member"))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.NOT_FOUND));
    }

    @Test
    void 게시본이_있으면_초안이_아니라_게시본_문항으로_검사한다() {
        // 게시본(2)에는 q1, 최신 초안(3)에는 q9만 있다.
        DocumentReference recruitment = saveRecruitment("rct_5", 2, 3, 2);
        saveForm(recruitment, 2, "q1");
        saveForm(recruitment, 3, "q9");

        assertThat(repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member")).isEqualTo(3);
    }

    @Test
    void 게시본에_없고_초안에만_있는_문항은_400이고_아무것도_쓰지_않는다() {
        DocumentReference recruitment = saveRecruitment("rct_5", 2, 3, 2);
        saveForm(recruitment, 2, "q1");
        saveForm(recruitment, 3, "q9");

        assertThatThrownBy(() -> repository.saveNewVersion("rct_5", List.of(item("a", 100, "q9")), "test-member"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.VALIDATION_FAILED);
                    assertThat(e.getMessage()).isEqualTo("평가 기준을 확인해주세요.");
                });

        assertThat(get(recruitment).getLong("currentCriteriaVersion")).isEqualTo(2);
        assertThat(get(recruitment.collection("criteriaVersions").document("3")).exists()).isFalse();
    }

    @Test
    void 게시본이_없으면_최신_초안_문항으로_검사한다() {
        DocumentReference recruitment = saveRecruitment("rct_5", null, 3, null);
        saveForm(recruitment, 2, "old");
        saveForm(recruitment, 3, "q1");

        assertThat(repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member")).isEqualTo(1);
        assertThatThrownBy(() -> repository.saveNewVersion("rct_5", List.of(item("a", 100, "old")), "test-member"))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.VALIDATION_FAILED));
    }

    @Test
    void 검사_기준_폼_문서가_없으면_500용_IllegalStateException이다() {
        saveRecruitment("rct_5", null, 3, 2);

        assertThatThrownBy(() -> repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 폼이_아직_없는_회차는_문항_참조가_모두_400이다() {
        saveRecruitment("rct_5", null, null);

        assertThatThrownBy(() -> repository.saveNewVersion("rct_5", List.of(item("a", 100, "q1")), "test-member"))
                .isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.VALIDATION_FAILED));
    }

    @Test
    void 채점_상태와_상관없이_이전_버전_지원서를_모두_센다() {
        saveApplication("rct_5", false, "PENDING", 1);
        saveApplication("rct_5", false, "RUNNING", 1);
        saveApplication("rct_5", false, "FAILED", 2);
        saveApplication("rct_5", false, "DONE", 2);
        // 세지 않는 것: 새 버전 · 더 높은 버전, 삭제됨, 다른 회차, 기준 버전 없음
        saveApplication("rct_5", false, "DONE", 3);
        saveApplication("rct_5", false, "PENDING", 4);
        saveApplication("rct_5", true, "DONE", 1);
        saveApplication("rct_other", false, "DONE", 1);
        saveApplication("rct_5", false, "PENDING", null);

        assertThat(repository.countScoredBefore("rct_5", 3)).isEqualTo(4);
        assertThat(repository.countScoredBefore("rct_5", 2)).isEqualTo(2);
        assertThat(repository.countScoredBefore("rct_5", 1)).isZero();
        assertThat(repository.countScoredBefore("rct_none", 3)).isZero();
    }

    private DocumentReference saveRecruitment(String rid, Integer currentCriteriaVersion, Integer latestFormVersion) {
        return saveRecruitment(rid, currentCriteriaVersion, latestFormVersion, null);
    }

    private DocumentReference saveRecruitment(String rid, Integer currentCriteriaVersion, Integer latestFormVersion,
            Integer publishedFormVersion) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("cohort", 5);
        doc.put("title", "가짜 모집");
        doc.put("currentCriteriaVersion", currentCriteriaVersion);
        doc.put("latestFormVersion", latestFormVersion);
        doc.put("publishedFormVersion", publishedFormVersion);
        DocumentReference reference = firestore.collection("recruitments").document(rid);
        FirestoreFutures.await(reference.set(doc));
        return reference;
    }

    private void saveForm(DocumentReference recruitment, int version, String... questionIds) {
        List<Map<String, Object>> questions = java.util.Arrays.stream(questionIds)
                .map(id -> Map.<String, Object>of("questionId", id, "type", "SHORT_TEXT", "title", "가짜 문항"))
                .toList();
        FirestoreFutures.await(recruitment.collection("formVersions").document(String.valueOf(version))
                .set(Map.of("version", version, "status", "DRAFT", "questions", questions)));
    }

    private void saveApplication(String rid, boolean deleted, String status, Integer criteriaVersion) {
        Map<String, Object> scoring = new HashMap<>();
        scoring.put("status", status);
        if (criteriaVersion != null) {
            scoring.put("criteriaVersion", criteriaVersion);
        }
        FirestoreFutures.await(firestore.collection("applications").document().set(
                Map.of("rid", rid, "deleted", deleted, "scoring", scoring)));
    }

    private static CriteriaItem item(String itemId, int weight, String... questionIds) {
        return new CriteriaItem(itemId, "항목 " + itemId, List.of(questionIds), "기준", weight);
    }

    private static DocumentSnapshot get(DocumentReference reference) {
        return FirestoreFutures.await(reference.get());
    }
}
