package com.gdgocdgu.homepage.recruit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** DB 없이 일일 작업의 실패 · 동시 수정 처리만 확인한다. */
class RecruitmentDailyJobServiceTest {

    private static final Instant NOW = Instant.parse("2027-03-06T00:00:00Z");

    @Test
    void 한_회차가_실패해도_나머지를_저장하고_실패를_알린다() {
        List<String> saved = new ArrayList<>();
        RecruitmentDailyJobService service = service((rid, updater) -> {
            if (rid.equals("rct_1")) {
                throw new IllegalStateException("Firestore 오류");
            }
            saved.add(rid);
            return updater.apply(ended(2, RecruitmentStatus.OPEN, false), false);
        });

        assertThatThrownBy(service::run).isInstanceOf(IllegalStateException.class).hasMessageContaining("1건");
        assertThat(saved).containsExactly("rct_2");
    }

    @Test
    void 그사이_운영진이_수동_마감했으면_세지_않고_그대로_둔다() {
        List<Recruitment> results = new ArrayList<>();
        RecruitmentDailyJobService service = service((rid, updater) -> {
            Recruitment result = updater.apply(ended(1, RecruitmentStatus.CLOSED, true), false);
            results.add(result);
            return result;
        });

        assertThat(service.run()).isEqualTo(new RecruitmentDailyJobService.Result(0, 0));
        assertThat(results).hasSize(2).allMatch(Recruitment::closedManually);
    }

    private interface Update {
        Recruitment run(String rid, RecruitmentAdminRepository.RecruitmentUpdater updater);
    }

    private static RecruitmentDailyJobService service(Update update) {
        RecruitmentAdminRepository admin = new RecruitmentAdminRepository() {
            @Override
            public boolean create(NewRecruitment recruitment) {
                throw new UnsupportedOperationException();
            }

            @Override
            public Recruitment update(String rid, RecruitmentUpdater updater, String actorId, Instant now) {
                return update.run(rid, updater);
            }
        };
        return new RecruitmentDailyJobService(InMemoryRecruitmentRepository.of(
                ended(1, RecruitmentStatus.OPEN, false), ended(2, RecruitmentStatus.OPEN, false)),
                admin, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Recruitment ended(int cohort, RecruitmentStatus status, boolean closedManually) {
        return new Recruitment("rct_" + cohort, cohort, cohort + "기 모집", status, closedManually,
                Instant.parse("2027-02-20T00:00:00Z"), Instant.parse("2027-03-05T00:00:00Z"),
                List.of("BE"), "안내", 3, null);
    }
}
