package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** 회원 등록과 최초 초대 발송을 담당한다. RCT-027에서도 재사용한다. */
@Service
public class UserRegistrationService {

    private static final Logger log = LoggerFactory.getLogger(UserRegistrationService.class);

    private final UserRegistrationRepository repository;
    private final AccessAuthenticationService authenticationService;
    private final InvitationService invitationService;
    private final InvitationMailService invitationMailService;
    private final Clock clock;

    UserRegistrationService(UserRegistrationRepository repository,
                            AccessAuthenticationService authenticationService, InvitationService invitationService,
                            InvitationMailService invitationMailService, Clock clock) {
        this.repository = repository;
        this.authenticationService = authenticationService;
        this.invitationService = invitationService;
        this.invitationMailService = invitationMailService;
        this.clock = clock;
    }

    public RegistrationResult register(CreateUserRequest request, AuthenticatedMember actor) {
        if (actor == null || actor.userId() == null || actor.userId().isBlank()) {
            throw new ApiException(CommonErrorCode.AUTH_REQUIRED);
        }
        authenticationService.requireAdmin(actor);
        CreateUserRequest validated = UserRegistrationValidator.validate(request);
        String userId = repository.register(validated, actor.userId(), clock.instant());
        return new RegistrationResult(userId, sendInvitation(userId, actor.userId()));
    }

    private boolean sendInvitation(String userId, String actorId) {
        InvitationService.PendingInvitation invitation;
        try {
            invitation = invitationService.prepareInitial(userId);
        } catch (RuntimeException e) {
            // 회원은 이미 등록됐으므로 초대 실패만 결과에 반영한다.
            log.warn("회원 등록 후 초대 발급 실패: userId={}, error={}", userId, e.getClass().getSimpleName());
            return false;
        }

        MailResult result;
        try {
            result = invitationMailService.send(invitation);
        } catch (RuntimeException e) {
            log.warn("초대 메일 발송 확인 불가: userId={}, error={}", userId, e.getClass().getSimpleName());
            result = MailResult.unknown();
        }

        try {
            return invitationService.completeInitial(invitation, actorId, result);
        } catch (RuntimeException e) {
            log.warn("초대 발송 결과 저장 실패: userId={}, error={}", userId, e.getClass().getSimpleName());
            // 발송을 반복하지 않고 멱등적인 DB 결과 저장만 다시 시도한다.
            try {
                return invitationService.completeInitial(invitation, actorId, result);
            } catch (RuntimeException retryError) {
                log.warn("초대 발송 결과 재저장 실패: userId={}, error={}", userId, retryError.getClass().getSimpleName());
                return false;
            }
        }
    }

    public record RegistrationResult(String userId, boolean invitationEmailSent) {
    }
}
