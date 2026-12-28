package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Instant;

/** 지원서 한 건의 운영진 수정 (RCT-021 · 032 · 033). 지원서가 없거나 삭제됐으면 모두 NOT_FOUND다. */
interface ApplicantEditRepository {

    /**
     * 면접 일정을 저장하고 이력을 남긴다. 저장된 일정과 같으면 바꾸지 않는다.
     * 활성 운영진이 아닌 면접관이 있으면 VALIDATION_FAILED, 서류 합격자가 아니면 NOT_ELIGIBLE,
     * 면접 결과가 고정됐으면 RESULT_FIXED, 같은 회차의 다른 면접과 면접관 시간이 겹치면 SLOT_CONFLICT.
     *
     * @return 서류 합격 메일로 알린 시각이나 장소가 바뀌었는지
     */
    boolean saveInterview(String aid, InterviewSchedule schedule, AuthenticatedMember actor, Instant now);

    /**
     * 이메일과 중복 방지 키를 함께 바꾼다. 이력에는 가린 이메일만 남긴다. 지금과 같은 이메일이면 바꾸지 않는다.
     * 같은 회차의 다른 지원서가 쓰는 이메일이면 APPLICATION_DUPLICATED.
     *
     * @param email 정규화한 이메일
     */
    void changeEmail(String aid, String email, AuthenticatedMember actor, Instant now);

    /** 삭제 상태로 바꾸고 중복 방지 키를 지운다. 회원으로 등록한 지원자면 ALREADY_REGISTERED. */
    void delete(String aid, String reason, AuthenticatedMember actor, Instant now);
}
