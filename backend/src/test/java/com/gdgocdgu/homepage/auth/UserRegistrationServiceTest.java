package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.auth.InvitationService.SendType;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class UserRegistrationServiceTest {

    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");
    private static final AuthenticatedMember ADMIN = new AuthenticatedMember("usr_admin", "테스트 운영진", "ADMIN");
    private static final CreateUserRequest REQUEST = new CreateUserRequest(
            " 테스트 회원 ", "2099000001", " Member@Example.COM ", "GENERAL", 5);

    private final UserRegistrationRepository repository = mock(UserRegistrationRepository.class);
    private final AccessAuthenticationService authentication = new AccessAuthenticationService(
            mock(AccessTokenVerifier.class), mock(LoginMemberRepository.class));
    private final InvitationRepository invitations = mock(InvitationRepository.class);
    private final InvitationMailService mail = mock(InvitationMailService.class);
    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    private final UserRegistrationService service = new UserRegistrationService(
            repository, authentication, new InvitationService(invitations, mail, authentication, clock), clock);

    @Test
    void 검증한_회원_정보와_등록자를_저장에_전달한다() {
        givenRegistration();
        when(mail.send(any())).thenReturn(MailResult.sent());
        when(complete(MailResult.sent())).thenReturn(true);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", true));
        verify(mail).send(any());
    }

    @Test
    void 발송_실패여도_회원_등록은_유지한다() {
        givenRegistration();
        MailResult failure = MailResult.failed("MAIL_AUTH_FAILED");
        when(mail.send(any())).thenReturn(failure);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verifyCompletion(failure);
    }

    @Test
    void 발송_여부가_불명확해도_회원_등록을_유지하고_메일을_다시_보내지_않는다() {
        givenRegistration();
        when(mail.send(any())).thenReturn(MailResult.unknown());

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verifyCompletion(MailResult.unknown());
        verify(mail).send(any());
    }

    @Test
    void 초대_발급에_실패해도_회원_등록은_유지한다() {
        givenRegistration();
        when(invitations.reserve(eq("usr_created"), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenThrow(new IllegalStateException("test"));

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verifyNoInteractions(mail);
    }

    @Test
    void 발송_결과_저장에_실패해도_메일은_한_번만_보낸다() {
        givenRegistration();
        when(mail.send(any())).thenReturn(MailResult.sent());
        when(complete(MailResult.sent()))
                .thenThrow(new IllegalStateException("test"))
                .thenReturn(true);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", true));
        verify(mail).send(any());
    }

    @Test
    void 발송_결과를_끝내_저장하지_못하면_초대_성공을_반환하지_않는다() {
        givenRegistration();
        when(mail.send(any())).thenReturn(MailResult.sent());
        when(complete(MailResult.sent()))
                .thenThrow(new IllegalStateException("test"));

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verify(mail).send(any());
    }

    @Test
    void 일반_회원은_사용자를_추가할_수_없다() {
        assertThatThrownBy(() -> service.register(REQUEST, new AuthenticatedMember("usr_general", "테스트 회원", "GENERAL")))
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

    private void givenRegistration() {
        CreateUserRequest normalized = new CreateUserRequest("테스트 회원", "2099000001", "member@example.com", "GENERAL", 5);
        when(repository.register(normalized, ADMIN.userId(), NOW)).thenReturn("usr_created");
        when(invitations.reserve(eq("usr_created"), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn("member@example.com");
    }

    private boolean complete(MailResult result) {
        return invitations.complete(eq("usr_created"), anyString(), eq("member@example.com"),
                eq(ADMIN.userId()), eq(SendType.INITIAL), eq(result), eq(NOW));
    }

    private void verifyCompletion(MailResult result) {
        verify(invitations).complete(eq("usr_created"), anyString(), eq("member@example.com"),
                eq(ADMIN.userId()), eq(SendType.INITIAL), eq(result), eq(NOW));
    }
}
