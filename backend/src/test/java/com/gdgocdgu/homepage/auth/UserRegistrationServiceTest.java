package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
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
    private final InvitationService invitations = mock(InvitationService.class);
    private final InvitationMailService mail = mock(InvitationMailService.class);
    private final UserRegistrationService service = new UserRegistrationService(
            repository, authentication, invitations, mail, Clock.fixed(NOW, ZoneOffset.UTC));

    @Test
    void 검증한_회원_정보와_등록자를_저장에_전달한다() {
        InvitationService.PendingInvitation invitation = givenRegistration();
        when(mail.send(invitation)).thenReturn(MailResult.sent());
        when(invitations.completeInitial(invitation, ADMIN.userId(), MailResult.sent())).thenReturn(true);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", true));
        verify(mail).send(invitation);
    }

    @Test
    void 발송_실패여도_회원_등록은_유지한다() {
        InvitationService.PendingInvitation invitation = givenRegistration();
        MailResult failure = MailResult.failed("MAIL_AUTH_FAILED");
        when(mail.send(invitation)).thenReturn(failure);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verify(invitations).completeInitial(invitation, ADMIN.userId(), failure);
    }

    @Test
    void 발송_여부가_불명확해도_회원_등록을_유지하고_메일을_다시_보내지_않는다() {
        InvitationService.PendingInvitation invitation = givenRegistration();
        when(mail.send(invitation)).thenReturn(MailResult.unknown());

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verify(invitations).completeInitial(invitation, ADMIN.userId(), MailResult.unknown());
        verify(mail).send(invitation);
    }

    @Test
    void 초대_발급에_실패해도_회원_등록은_유지한다() {
        givenRegistration();
        when(invitations.prepareInitial("usr_created")).thenThrow(new IllegalStateException("test"));

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verifyNoInteractions(mail);
    }

    @Test
    void 발송_결과_저장에_실패해도_메일은_한_번만_보낸다() {
        InvitationService.PendingInvitation invitation = givenRegistration();
        when(mail.send(invitation)).thenReturn(MailResult.sent());
        when(invitations.completeInitial(invitation, ADMIN.userId(), MailResult.sent()))
                .thenThrow(new IllegalStateException("test"))
                .thenReturn(true);

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", true));
        verify(mail).send(invitation);
    }

    @Test
    void 발송_결과를_끝내_저장하지_못하면_초대_성공을_반환하지_않는다() {
        InvitationService.PendingInvitation invitation = givenRegistration();
        when(mail.send(invitation)).thenReturn(MailResult.sent());
        when(invitations.completeInitial(invitation, ADMIN.userId(), MailResult.sent()))
                .thenThrow(new IllegalStateException("test"));

        assertThat(service.register(REQUEST, ADMIN)).isEqualTo(new UserRegistrationService.RegistrationResult("usr_created", false));
        verify(mail).send(invitation);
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

    private InvitationService.PendingInvitation givenRegistration() {
        CreateUserRequest normalized = new CreateUserRequest("테스트 회원", "2099000001", "member@example.com", "GENERAL", 5);
        when(repository.register(normalized, ADMIN.userId(), NOW)).thenReturn("usr_created");
        InvitationService.PendingInvitation invitation = new InvitationService.PendingInvitation(
                "usr_created", "member@example.com", "test-token", "test-hash", NOW.plusSeconds(300));
        when(invitations.prepareInitial("usr_created")).thenReturn(invitation);
        return invitation;
    }
}
