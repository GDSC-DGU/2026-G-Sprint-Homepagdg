package com.gdgocdgu.homepage.recruit.applicant;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** 운영진 지원자 조회 (RCT-015 · 016). 읽기만 한다. */
public interface ApplicantRepository {

    /** 회차의 전형별 확정 상태. 두 전형이 항상 들어 있고, 회차가 없으면 비어 있다. */
    Optional<Map<Stage, StageLock>> findLocks(String rid);

    /** 회차의 지원서 전부. 삭제(RCT-033)된 지원서와 저장 구조가 깨진 지원서는 뺀다. 순서는 정하지 않는다. */
    List<ApplicantSummary> findActive(String rid);

    /** 지원서 한 건. 없거나 삭제됐으면 비어 있다. 검토 메모와 이력은 최신순이다. */
    Optional<ApplicationRecord> find(String aid);
}
