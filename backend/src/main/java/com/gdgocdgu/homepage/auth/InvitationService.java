package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.security.SecureTokens;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** 초대 토큰 발급, 발송 결과 기록 및 연결 대상 확인을 담당한다. */
@Service
class InvitationService {

    private static final Logger log = LoggerFactory.getLogger(InvitationService.class);

    // 32바이트 토큰을 패딩 없는 Base64url로 인코딩한 값만 허용한다.
    static final String TOKEN_PATTERN = "[A-Za-z0-9_-]{43}";
    static final Duration SEND_LEASE = Duration.ofMinutes(5);
    static final Duration RESEND_INTERVAL = Duration.ofMinutes(1);

    private final InvitationRepository repository;
    private final InvitationMailService mail;
    private final AccessAuthenticationService authentication;
    private final Clock clock;

    InvitationService(InvitationRepository repository, InvitationMailService mail,
                      AccessAuthenticationService authentication, Clock clock) {
        this.repository = repository;
        this.mail = mail;
        this.authentication = authentication;
        this.clock = clock;
    }

    enum SendType { INITIAL, RESEND }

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

    boolean sendInitial(String userId, String actorId) {
        try {
            return send(userId, actorId, SendType.INITIAL);
        } catch (RuntimeException e) {
            // 회원 등록은 이미 완료됐으므로 초대 실패만 응답에 반영한다.
            log.warn("회원 등록 후 초대 발급 실패: userId={}, error={}", userId, e.getClass().getSimpleName());
            return false;
        }
    }

    void resend(String userId, AuthenticatedMember actor) {
        requireAdmin(actor);
        if (!send(userId, actor.userId(), SendType.RESEND)) {
            throw new ApiException(AuthErrorCode.MAIL_SEND_FAILED);
        }
    }

    boolean unlinkGoogle(String userId, AuthenticatedMember actor) {
        requireAdmin(actor);
        // 연결 해제 커밋에 성공한 요청만 메일을 보낸다. 메일 실패는 연결 해제를 되돌리지 않는다.
        boolean active = repository.unlinkGoogle(userId, actor.userId());
        return active && sendInitial(userId, actor.userId());
    }

    private void requireAdmin(AuthenticatedMember actor) {
        if (actor == null || actor.userId() == null || actor.userId().isBlank()) {
            throw new ApiException(CommonErrorCode.AUTH_REQUIRED);
        }
        authentication.requireAdmin(actor);
    }

    private boolean send(String userId, String actorId, SendType type) {
        PendingInvitation invitation = prepare(userId, type);
        MailResult result;
        try {
            result = mail.send(invitation);
        } catch (RuntimeException e) {
            log.warn("초대 메일 발송 확인 불가: userId={}, error={}", userId, e.getClass().getSimpleName());
            result = MailResult.unknown();
        }

        try {
            return complete(invitation, actorId, type, result);
        } catch (RuntimeException e) {
            log.warn("초대 발송 결과 저장 실패: userId={}, error={}", userId, e.getClass().getSimpleName());
            // 메일은 한 번만 발송하고 결과 저장만 다시 시도한다.
            try {
                return complete(invitation, actorId, type, result);
            } catch (RuntimeException retryError) {
                log.warn("초대 발송 결과 재저장 실패: userId={}, error={}", userId, retryError.getClass().getSimpleName());
                return false;
            }
        }
    }

    PendingInvitation prepare(String userId, SendType type) {
        String token = SecureTokens.randomToken();
        String tokenHash = SecureTokens.hash(token);
        Instant now = clock.instant();
        Instant leaseUntil = now.plus(SEND_LEASE);

        // DB에는 해시만 넘기고 원문은 메일 발송 단계에 전달한다.
        String email = repository.reserve(userId, tokenHash, type, now, leaseUntil, now.plus(RESEND_INTERVAL));
        return new PendingInvitation(userId, email, token, tokenHash, leaseUntil);
    }

    private boolean complete(PendingInvitation invitation, String actorId, SendType type, MailResult result) {
        return repository.complete(invitation.userId(), invitation.tokenHash(), invitation.recipientEmail(),
                actorId, type, result, clock.instant());
    }

    record PendingInvitation(String userId, String recipientEmail, String token, String tokenHash, Instant leaseUntil) {
        @Override
        public String toString() {
            return "PendingInvitation[userId=" + userId + "]";
        }
    }
}
