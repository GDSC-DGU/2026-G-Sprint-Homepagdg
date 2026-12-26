package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Clock;
import org.springframework.stereotype.Service;

/** 회원 등록과 최초 초대 발송을 담당한다. RCT-027에서도 재사용한다. */
@Service
public class UserRegistrationService {

    private final UserRegistrationRepository repository;
    private final AccessAuthenticationService authenticationService;
    private final InvitationService invitationService;
    private final Clock clock;

    UserRegistrationService(UserRegistrationRepository repository,
                            AccessAuthenticationService authenticationService, InvitationService invitationService,
                            Clock clock) {
        this.repository = repository;
        this.authenticationService = authenticationService;
        this.invitationService = invitationService;
        this.clock = clock;
    }

    public RegistrationResult register(CreateUserRequest request, AuthenticatedMember actor) {
        if (actor == null || actor.userId() == null || actor.userId().isBlank()) {
            throw new ApiException(CommonErrorCode.AUTH_REQUIRED);
        }
        authenticationService.requireAdmin(actor);
        CreateUserRequest validated = UserRegistrationValidator.validate(request);
        String userId = repository.register(validated, actor.userId(), clock.instant());
        return new RegistrationResult(userId, invitationService.sendInitial(userId, actor.userId()));
    }

    public record RegistrationResult(String userId, boolean invitationEmailSent) {
    }
}
