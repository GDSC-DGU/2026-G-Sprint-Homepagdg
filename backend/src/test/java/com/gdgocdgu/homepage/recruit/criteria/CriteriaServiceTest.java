package com.gdgocdgu.homepage.recruit.criteria;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** 요청 검사와 service 흐름을 메모리 저장소로 확인한다. 저장소가 불리지 않아야 하는 경우도 본다. */
class CriteriaServiceTest {

    private final FakeRepository repository = new FakeRepository();
    private final CriteriaService service = new CriteriaService(repository);

    @Test
    void 올바른_요청이면_저장하고_버전과_재채점_대상_수를_돌려준다() {
        repository.version = 3;
        repository.needsRescore = 12;

        CriteriaSaveResponse response = service.save("rct_5", request(item("motivation", 30, "q1"), item("exp", 70, "q2", "q3")), "test-member");

        assertThat(response).isEqualTo(new CriteriaSaveResponse(3, 12));
        assertThat(repository.saved).hasSize(2);
        assertThat(repository.savedBy).isEqualTo("test-member");
        assertThat(repository.countedVersion).isEqualTo(3);
    }

    @Test
    void 집계가_실패해도_저장은_성공으로_돌려주고_needsRescore만_null이다() {
        repository.version = 4;
        repository.countFails = true;

        CriteriaSaveResponse response = service.save("rct_5", request(item("a", 100, "q1")), "test-member");

        assertThat(response.version()).isEqualTo(4);
        assertThat(response.needsRescore()).isNull();
        assertThat(repository.saved).hasSize(1);
    }

    @Test
    void 저장이_실패하면_집계를_하지_않고_예외를_그대로_던진다() {
        repository.saveFails = true;

        assertThatThrownBy(() -> service.save("rct_5", request(item("a", 100, "q1")), "test-member"))
                .isInstanceOf(IllegalStateException.class);
        assertThat(repository.countedVersion).isZero();
    }

    @Test
    void 가중치_합이_100이_아니면_400이다() {
        assertInvalid(request(item("a", 30, "q1"), item("b", 60, "q2")));
        assertInvalid(request(item("a", 60, "q1"), item("b", 60, "q2")));
    }

    @Test
    void 가중치가_1_미만이거나_없으면_400이다() {
        assertInvalid(request(item("a", 0, "q1"), item("b", 100, "q2")));
        assertInvalid(request(item("a", -10, "q1"), item("b", 110, "q2")));
        assertInvalid(request(new CriteriaRequest.Item("a", "항목", List.of("q1"), "기준", null)));
    }

    @Test
    void 항목이_없거나_20개를_넘으면_400이다() {
        assertInvalid(new CriteriaRequest(null));
        assertInvalid(new CriteriaRequest(List.of()));
        assertInvalid(null);
        List<CriteriaRequest.Item> items = new ArrayList<>();
        for (int i = 0; i < 21; i++) {
            items.add(new CriteriaRequest.Item("i" + i, "항목", List.of("q1"), "기준", i == 0 ? 80 : 1));
        }
        assertInvalid(new CriteriaRequest(items));
    }

    @Test
    void 항목_20개는_통과한다() {
        List<CriteriaRequest.Item> items = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            items.add(new CriteriaRequest.Item("i" + i, "항목", List.of("q1"), "기준", 5));
        }
        service.save("rct_5", new CriteriaRequest(items), "test-member");

        assertThat(repository.saved).hasSize(20);
    }

    @Test
    void 항목당_문항이_10개를_넘거나_없으면_400이다() {
        assertInvalid(request(item("a", 100, "q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10", "q11")));
        assertInvalid(request(item("a", 100)));
        assertInvalid(request(new CriteriaRequest.Item("a", "항목", null, "기준", 100)));
    }

    @Test
    void 항목당_문항_10개는_통과한다() {
        service.save("rct_5", request(item("a", 100, "q1", "q2", "q3", "q4", "q5", "q6", "q7", "q8", "q9", "q10")), "test-member");

        assertThat(repository.saved).hasSize(1);
    }

    @Test
    void 모든_항목의_문항을_합쳐_10개를_넘으면_400이다() {
        assertInvalid(request(
                item("a", 50, "q1", "q2", "q3", "q4", "q5", "q6"),
                item("b", 50, "q7", "q8", "q9", "q10", "q11")));
    }

    @Test
    void 항목끼리_같은_문항을_써도_합집합이_10개_이하면_통과한다() {
        service.save("rct_5", request(
                item("a", 50, "q1", "q2", "q3", "q4", "q5", "q6"),
                item("b", 50, "q1", "q7", "q8", "q9", "q10")), "test-member");

        assertThat(repository.saved).hasSize(2);
    }

    @Test
    void 문항_ID가_항목_안에서_중복이거나_비었으면_400이다() {
        assertInvalid(request(item("a", 100, "q1", "q1")));
        assertInvalid(request(item("a", 100, " ")));
        assertInvalid(request(item("a", 100, "q".repeat(101))));
    }

    @Test
    void guide가_2000자를_넘거나_비었으면_400이다() {
        assertInvalid(request(new CriteriaRequest.Item("a", "항목", List.of("q1"), "가".repeat(2001), 100)));
        assertInvalid(request(new CriteriaRequest.Item("a", "항목", List.of("q1"), " ", 100)));
        assertInvalid(request(new CriteriaRequest.Item("a", "항목", List.of("q1"), null, 100)));
    }

    @Test
    void guide_2000자는_통과한다() {
        service.save("rct_5", request(new CriteriaRequest.Item("a", "항목", List.of("q1"), "가".repeat(2000), 100)), "test-member");

        assertThat(repository.saved).hasSize(1);
    }

    @Test
    void 길이는_글자_수가_아니라_코드_포인트_수로_센다() {
        // 이모지는 UTF-16으로 2칸이지만 파이썬 len으로는 1이다. 2000개면 통과해야 한다.
        service.save("rct_5", request(new CriteriaRequest.Item("a", "항목", List.of("q1"), "😀".repeat(2000), 100)), "test-member");

        assertThat(repository.saved).hasSize(1);
    }

    @Test
    void itemId와_name이_비었거나_길거나_itemId가_중복이면_400이다() {
        assertInvalid(request(new CriteriaRequest.Item(" ", "항목", List.of("q1"), "기준", 100)));
        assertInvalid(request(new CriteriaRequest.Item("a", "", List.of("q1"), "기준", 100)));
        assertInvalid(request(new CriteriaRequest.Item("a", "가".repeat(101), List.of("q1"), "기준", 100)));
        assertInvalid(request(new CriteriaRequest.Item("a".repeat(101), "항목", List.of("q1"), "기준", 100)));
        assertInvalid(request(item("a", 50, "q1"), item("a", 50, "q2")));
    }

    @Test
    void 검사에_실패하면_저장소를_부르지_않는다() {
        assertInvalid(request(item("a", 30, "q1")));

        assertThat(repository.saved).isNull();
        assertThat(repository.countedVersion).isZero();
    }

    private void assertInvalid(CriteriaRequest request) {
        assertThatThrownBy(() -> service.save("rct_5", request, "test-member"))
                .isInstanceOfSatisfying(ApiException.class, e -> {
                    assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.VALIDATION_FAILED);
                    assertThat(e.getMessage()).isEqualTo("평가 기준을 확인해주세요.");
                });
    }

    private static CriteriaRequest request(CriteriaRequest.Item... items) {
        return new CriteriaRequest(List.of(items));
    }

    private static CriteriaRequest.Item item(String itemId, int weight, String... questionIds) {
        return new CriteriaRequest.Item(itemId, "항목 " + itemId, List.of(questionIds), "5: 좋음 / 1: 나쁨", weight);
    }

    private static class FakeRepository implements CriteriaRepository {
        int version = 1;
        long needsRescore;
        List<CriteriaItem> saved;
        int countedVersion;
        boolean countFails;
        boolean saveFails;
        String savedBy;

        @Override
        public CriteriaResponse findCurrent(String rid) {
            return new CriteriaResponse(1, List.of());
        }

        @Override
        public int saveNewVersion(String rid, List<CriteriaItem> items, String createdBy) {
            savedBy = createdBy;
            if (saveFails) {
                throw new IllegalStateException("저장 실패");
            }
            saved = items;
            return version;
        }

        @Override
        public long countScoredBefore(String rid, int version) {
            countedVersion = version;
            if (countFails) {
                throw new IllegalStateException("집계 실패");
            }
            return needsRescore;
        }
    }
}
