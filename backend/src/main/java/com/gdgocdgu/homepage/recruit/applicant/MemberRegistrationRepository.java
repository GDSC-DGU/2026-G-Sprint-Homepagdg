package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** 합격자 회원 등록에 필요한 지원서 조회와 처리 결과 기록 (RCT-027). 회원은 AUTH의 등록 서비스가 만든다. */
interface MemberRegistrationRepository {

    /** 회차가 없으면 NOT_FOUND, 면접 전형이 확정되지 않았으면 STAGE_NOT_CONFIRMED. */
    int requireConfirmedCohort(String rid);

    /** 등록 직전의 지원서. 이 회차에 없거나 삭제됐으면 빈 값. */
    Optional<Candidate> find(String rid, String aid);

    /** 학번 또는 이메일이 같은 기존 회원. 학번이 같은 회원을 먼저 찾는다. */
    Optional<ExistingMember> findExisting(String studentId, String email);

    /**
     * 지원서의 member와 이력, 회차의 membersRegistered를 함께 남긴다. 이 등록으로 회원을 만들고 초대까지 마친
     * 지원서(CREATED)와 새로 알게 된 것이 없는 결과는 기록하지 않는다.
     *
     * @param history 이력에 보여줄 문장. 개인정보는 넣지 않는다.
     */
    void record(String rid, MemberRegistrationResponse.Item item, String history, AuthenticatedMember actor, Instant now);

    /**
     * @param finalPass 서류와 면접 모두 합격
     * @param confirmed 면접 전형이 지금도 확정 상태
     * @param created   이 등록으로 회원을 만들고 초대까지 마쳤는지. 다른 결과는 다시 확인해야 한다.
     * @param userId    기록된 회원의 userId. 없으면 null
     */
    record Candidate(String name, String studentId, String email, boolean finalPass, boolean confirmed,
            boolean created, String userId) {

        @Override
        public String toString() {
            return "Candidate[created=" + created + "]";
        }
    }

    /** @param needsInvitation 지원자 본인(학번이 같음)인데 Google 연결 전이고 쓸 수 있는 초대도 없는지 */
    record ExistingMember(String userId, boolean needsInvitation) {
    }
}
