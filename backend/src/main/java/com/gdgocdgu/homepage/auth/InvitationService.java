package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.security.SecureTokens;
import com.gdgocdgu.homepage.common.mail.MailResult;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.stereotype.Service;

/** 첫 초대 메일에 사용할 토큰을 발급하고 발송 대기로 저장한다. */
@Service
class InvitationService {

    static final Duration SEND_LEASE = Duration.ofMinutes(5);
    static final Duration RESEND_INTERVAL = Duration.ofMinutes(1);

    private final InvitationRepository repository;
    private final Clock clock;

    InvitationService(InvitationRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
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
