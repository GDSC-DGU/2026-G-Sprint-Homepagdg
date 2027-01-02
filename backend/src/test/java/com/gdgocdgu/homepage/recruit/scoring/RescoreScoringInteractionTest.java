package com.gdgocdgu.homepage.recruit.scoring;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.recruit.rescore.RescoreService;
import com.gdgocdgu.homepage.recruit.scoring.ScoringModels.RequeueOutcome;
import com.gdgocdgu.homepage.recruit.scoring.ScoringModels.ScoredItem;
import com.gdgocdgu.homepage.recruit.scoring.ScoringModels.ScoredResult;
import com.gdgocdgu.homepage.recruit.scoring.ScoringModels.Started;
import com.gdgocdgu.homepage.recruit.scoring.ScoringModels.StuckKind;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/** 재채점(RCT-014)과 채점(RCT-028 · 031)이 같은 문서를 어떻게 주고받는지 에뮬레이터에서 확인한다. */
@SpringBootTest
class RescoreScoringInteractionTest {

    private static final ScoredResult RESULT = new ScoredResult(
            List.of(new ScoredItem("a", "항목A", 4, 100, 80.0, "사유")), 80.0, "m", "p1", false);

    private static final AuthenticatedMember ACTOR =
            new AuthenticatedMember("usr_admin", "운영진", "ADMIN");

    @Autowired
    RescoreService rescoreService;
    @Autowired
    FirestoreScoringRepository scoringRepository;
    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;

    @BeforeEach
    void 준비한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        DocumentReference recruitment = firestore.collection("recruitments").document("rct_5");
        FirestoreFutures.await(recruitment.set(Map.of("cohort", 5, "currentCriteriaVersion", 2,
                "stages", Map.of("DOCUMENT", Map.of("confirmed", false)))));
        for (int version : new int[] {1, 2}) {
            FirestoreFutures.await(recruitment.collection("criteriaVersions").document(String.valueOf(version))
                    .set(Map.of("version", version, "items", List.of(Map.of("itemId", "a", "name", "항목A",
                            "questionIds", List.of("q1"), "guide", "가짜 기준", "weight", 100)))));
        }
        FirestoreFutures.await(recruitment.collection("formVersions").document("1").set(Map.of("version", 1,
                "questions", List.of(Map.of("questionId", "q1", "title", "가짜 문항", "type", "TEXT")))));
        Map<String, Object> scoring = new HashMap<>();
        scoring.put("status", "PENDING");
        scoring.put("criteriaVersion", 1);
        scoring.put("attempts", 0);
        FirestoreFutures.await(firestore.collection("applications").document("a_1").set(Map.of(
                "rid", "rct_5", "formVersion", 1, "deleted", false,
                "answers", List.of(Map.of("questionId", "q1", "value", "가짜 답")), "scoring", scoring)));
    }

    private DocumentSnapshot app() {
        return FirestoreFutures.await(firestore.collection("applications").document("a_1").get());
    }

    @Test
    void 이전_버전으로_채점_중일_때_재채점하면_늦게_끝난_이전_결과는_버려지고_새_버전만_저장된다() {
        // 이전 버전(1)으로 RUNNING 중
        assertThat(scoringRepository.start("a_1", 1, "old-run")).isInstanceOf(Started.class);

        assertThat(rescoreService.rescore("a_1", ACTOR).criteriaVersion()).isEqualTo(2);

        // 늦게 끝난 이전 작업: 결과 · 실패 · 재시도 모두 버려지고 문서는 그대로 PENDING(v2)
        assertThat(scoringRepository.saveDone("a_1", 1, "old-run", RESULT)).isFalse();
        assertThat(scoringRepository.saveFailed("a_1", 1, "old-run", "X")).isFalse();
        assertThat(scoringRepository.releaseForRetry("a_1", 1, "old-run", "X", 3))
                .isEqualTo(ScoringModels.RetryResult.STALE);
        assertThat(app().getString("scoring.status")).isEqualTo("PENDING");
        assertThat(app().getLong("scoring.criteriaVersion")).isEqualTo(2);
        assertThat(app().get("scoring.totalScore")).isNull();
        // 이전 버전 요청은 시작도 못 한다
        assertThat(scoringRepository.start("a_1", 1, "late")).isEqualTo(
                new ScoringModels.Finished(ScoringStatus.SKIPPED_STALE));

        // 새 버전 작업은 정상 진행
        assertThat(scoringRepository.start("a_1", 2, "new-run")).isInstanceOf(Started.class);
        assertThat(scoringRepository.saveDone("a_1", 2, "new-run", RESULT)).isTrue();
        assertThat(app().getString("scoring.status")).isEqualTo("DONE");
        assertThat(app().getLong("scoring.criteriaVersion")).isEqualTo(2);
    }

    @Test
    void 큐에_아무것도_등록되지_않아_PENDING으로_남은_재채점_지원서는_RCT_031이_다시_잡는다() throws Exception {
        // 테스트 환경의 큐는 로그만 남기는 구현이라 실제로 아무 작업도 등록하지 않는다.
        rescoreService.rescore("a_1", ACTOR);
        Instant later = Instant.now().plusSeconds(6 * 60);

        assertThat(scoringRepository.findStuck(StuckKind.PENDING, later, 100))
                .extracting(ScoringModels.StuckApplication::aid).containsExactly("a_1");
        var result = scoringRepository.requeueIfStuck("a_1", StuckKind.PENDING, later, later, 3);
        assertThat(result.outcome()).isEqualTo(RequeueOutcome.REQUEUED);
        assertThat(result.criteriaVersion()).isEqualTo(2);
    }
}
