package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Clock;
import org.springframework.stereotype.Service;

/** 회원 등록 요청을 검증하고 저장을 요청한다. */
@Service
class UserRegistrationService {

    private final UserRegistrationRepository repository;
    private final AccessAuthenticationService authenticationService;
    private final Clock clock;

    UserRegistrationService(UserRegistrationRepository repository,
                            AccessAuthenticationService authenticationService, Clock clock) {
        this.repository = repository;
        this.authenticationService = authenticationService;
        this.clock = clock;
    }

    String register(CreateUserRequest request, AuthenticatedMember actor) {
        if (actor == null || actor.userId() == null || actor.userId().isBlank()) {
            throw new ApiException(CommonErrorCode.AUTH_REQUIRED);
        }
        authenticationService.requireAdmin(actor);
        CreateUserRequest validated = UserRegistrationValidator.validate(request);
        return repository.register(validated, actor.userId(), clock.instant());
    }
}
