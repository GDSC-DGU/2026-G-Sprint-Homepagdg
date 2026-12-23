package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class UserRegistrationServiceTest {

    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");
    private static final AuthenticatedMember ADMIN = new AuthenticatedMember("usr_admin", "ADMIN");
    private static final CreateUserRequest REQUEST = new CreateUserRequest(
            " 테스트 회원 ", "2099000001", " Member@Example.COM ", "GENERAL", 5);

    private final UserRegistrationRepository repository = mock(UserRegistrationRepository.class);
    private final AccessAuthenticationService authentication = new AccessAuthenticationService(
            mock(AccessTokenVerifier.class), mock(LoginMemberRepository.class));
    private final UserRegistrationService service = new UserRegistrationService(
            repository, authentication, Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void 검증한_회원_정보와_등록자를_저장에_전달한다() {
        CreateUserRequest normalized = new CreateUserRequest(
                "테스트 회원", "2099000001", "member@example.com", "GENERAL", 5);
        when(repository.register(normalized, ADMIN.userId(), NOW)).thenReturn("usr_created");

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo("usr_created");
    }

    @Test
    void 일반_회원은_사용자를_추가할_수_없다() {
        assertThatThrownBy(() -> service.register(REQUEST, new AuthenticatedMember("usr_general", "GENERAL")))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.FORBIDDEN);
        verifyNoInteractions(repository);
    }

    @Test
    void 등록자가_없으면_인증_오류다() {
        assertThatThrownBy(() -> service.register(REQUEST, null))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.AUTH_REQUIRED);
        verifyNoInteractions(repository);
    }

    @Test
    void 입력값이_잘못되면_DB에_저장하지_않는다() {
        assertThatThrownBy(() -> service.register(null, ADMIN))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.VALIDATION_FAILED);
        verifyNoInteractions(repository);
    }
}
