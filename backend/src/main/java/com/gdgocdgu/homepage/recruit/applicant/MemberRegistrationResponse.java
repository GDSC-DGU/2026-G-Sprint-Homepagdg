package com.gdgocdgu.homepage.recruit.applicant;

import java.util.List;

/** API-RCT-027 응답. items는 처리한 순서이며, 등록하지 못한 지원자도 사유와 함께 들어간다. */
public record MemberRegistrationResponse(int cohort, Counts counts, List<Item> items) {

    static MemberRegistrationResponse of(int cohort, List<Item> items) {
        return new MemberRegistrationResponse(cohort,
                new Counts(count(items, Status.CREATED), count(items, Status.ALREADY_MEMBER),
                        count(items, Status.INVITATION_FAILED), count(items, Status.FAILED)),
                items);
    }

    private static int count(List<Item> items, Status status) {
        return (int) items.stream().filter(item -> item.status() == status).count();
    }

    public record Counts(int created, int alreadyMember, int invitationFailed, int failed) {
    }

    /** @param userId 회원을 만들지 못했거나 기존 회원을 찾지 못했으면 null */
    public record Item(String aid, Status status, String userId, String reason) {
    }

    public enum Status {
        CREATED,
        ALREADY_MEMBER,
        /** 회원은 만들었지만 초대 메일 발송을 확인하지 못했다. */
        INVITATION_FAILED,
        FAILED
    }
}
