package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.security.SecureTokens;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Service;

/** 초대 토큰 발급, 발송 결과 기록 및 연결 대상 확인을 담당한다. */
@Service
class InvitationService {

    // 32바이트 토큰을 패딩 없는 Base64url로 인코딩한 값만 허용한다.
    static final String TOKEN_PATTERN = "[A-Za-z0-9_-]{43}";
    static final Duration SEND_LEASE = Duration.ofMinutes(5);
    static final Duration RESEND_INTERVAL = Duration.ofMinutes(1);

    private final InvitationRepository repository;
    private final Clock clock;

    InvitationService(InvitationRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    Invitee verify(String invitationToken) {
        var member = repository.findInvitee(SecureTokens.hash(invitationToken), clock.instant());
        String studentId = IdentityNormalizer.studentId(member.studentId());
        if (studentId == null || member.name() == null || member.name().isBlank()) {
            throw new IllegalStateException("초대 대상의 이름 또는 학번이 올바르지 않습니다.");
        }
        return new Invitee(member.name(), studentId.substring(0, 4) + "****" + studentId.substring(8));
    }

    record Invitee(String name, String maskedStudentId) {
    }

    PendingInvitation prepareInitial(String userId) {
        String token = SecureTokens.randomToken();
        String tokenHash = SecureTokens.hash(token);
        Instant now = clock.instant();
        Instant leaseUntil = now.plus(SEND_LEASE);

        // DB에는 해시만 넘기고 원문은 메일 발송 단계에 전달한다.
        String email = repository.reserveInitial(userId, tokenHash, now, leaseUntil, now.plus(RESEND_INTERVAL));
        return new PendingInvitation(userId, email, token, tokenHash, leaseUntil);
    }

    boolean completeInitial(PendingInvitation invitation, String actorId, MailResult result) {
        return repository.completeInitial(invitation.userId(), invitation.tokenHash(), invitation.recipientEmail(),
                actorId, result, clock.instant());
    }

    record PendingInvitation(String userId, String recipientEmail, String token, String tokenHash, Instant leaseUntil) {
        @Override
        public String toString() {
            return "PendingInvitation[userId=" + userId + "]";
        }
    }
}
