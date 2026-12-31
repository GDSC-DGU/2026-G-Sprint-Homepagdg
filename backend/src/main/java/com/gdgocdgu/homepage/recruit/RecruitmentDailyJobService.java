package com.gdgocdgu.homepage.recruit;

import java.time.Clock;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * 기간에 따른 모집 상태 저장 (API-RCT-030). Cloud Scheduler가 매일 0시(KST)에 부른다.
 * 지원 접수는 이 작업과 상관없이 매 요청 {@link Recruitment#applyState}로 판단한다.
 */
@Service
class RecruitmentDailyJobService {

    private static final Logger log = LoggerFactory.getLogger(RecruitmentDailyJobService.class);

    /** 회차의 updatedBy에 남기는 값. 사람이 아니라 이 작업이 바꿨다는 뜻이다. */
    static final String ACTOR = "system";

    private final RecruitmentRepository recruitmentRepository;
    private final RecruitmentAdminRepository adminRepository;
    private final Clock clock;

    RecruitmentDailyJobService(RecruitmentRepository recruitmentRepository,
            RecruitmentAdminRepository adminRepository, Clock clock) {
        this.recruitmentRepository = recruitmentRepository;
        this.adminRepository = adminRepository;
        this.clock = clock;
    }

    /**
     * 한 회차가 실패해도 나머지를 계속하고, 하나라도 실패했으면 끝에 예외를 던진다.
     * 다음 실행이 하루 뒤라 Scheduler가 다시 부르게 하기 위해서다. 이미 바뀐 회차는 다시 불러도 그대로다.
     */
    Result run() {
        Instant now = clock.instant();
        int opened = 0;
        int closed = 0;
        int failed = 0;
        for (Recruitment recruitment : recruitmentRepository.findAll()) {
            if (recruitment.statusAt(now) == recruitment.status()) {
                continue;
            }
            try {
                RecruitmentStatus saved = save(recruitment.rid(), now);
                if (saved == RecruitmentStatus.OPEN) {
                    opened++;
                } else if (saved == RecruitmentStatus.CLOSED) {
                    closed++;
                }
            } catch (RuntimeException e) {
                failed++;
                log.error("모집 상태 저장 실패: rid={}, error={}", recruitment.rid(), e.getClass().getSimpleName());
            }
        }
        log.info("모집 상태 저장 완료: opened={}, closed={}, failed={}", opened, closed, failed);
        if (failed > 0) {
            throw new IllegalStateException("모집 상태를 저장하지 못한 회차가 있습니다: " + failed + "건");
        }
        return new Result(opened, closed);
    }

    /** 목록을 읽은 뒤 운영진이 바꿨을 수 있어 트랜잭션에서 다시 계산한다. @return 새로 저장한 상태. 바뀌지 않았으면 null */
    private RecruitmentStatus save(String rid, Instant now) {
        AtomicReference<RecruitmentStatus> before = new AtomicReference<>();
        Recruitment saved = adminRepository.update(rid, (current, membersRegistered) -> {
            before.set(current.status());
            return current.withStatus(current.statusAt(now));
        }, ACTOR, now);
        return saved.status() == before.get() ? null : saved.status();
    }

    /** 응답 {@code data}. */
    record Result(int opened, int closed) {
    }
}
