package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.security.SecureTokens;
import com.gdgocdgu.homepage.auth.InvitationService.SendType;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class InvitationServiceTest {

    private static final String USER_ID = "usr_test";
    private static final String EMAIL = "member@example.com";
    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");

    private final InvitationRepository repository = mock(InvitationRepository.class);
    private final InvitationMailService mail = mock(InvitationMailService.class);
    private final AccessAuthenticationService auth = new AccessAuthenticationService(
            mock(AccessTokenVerifier.class), mock(LoginMemberRepository.class));
    private final InvitationService service = new InvitationService(repository, mail, auth, Clock.fixed(NOW, ZoneOffset.UTC));
    private final AuthenticatedMember admin = new AuthenticatedMember("usr_admin", "운영진", "ADMIN");

    @Test
    void 초대_확인은_해시로_조회하고_학번_중간_네_자리를_가린다() {
        String token = SecureTokens.randomToken();
        when(repository.findInvitee(SecureTokens.hash(token), NOW))
                .thenReturn(new InvitationRepository.InviteeDetails("테스트 회원", "2022123444"));

        assertThat(service.verify(token)).isEqualTo(new InvitationService.Invitee("테스트 회원", "2022****44"));
    }

    @Test
    void 잘못된_학번은_원문을_노출하지_않고_처리를_중단한다() {
        String token = SecureTokens.randomToken();
        when(repository.findInvitee(SecureTokens.hash(token), NOW))
                .thenReturn(new InvitationRepository.InviteeDetails("테스트 회원", "1234"));
        assertThatThrownBy(() -> service.verify(token)).isInstanceOf(IllegalStateException.class)
                .hasMessageNotContaining("1234");
    }

    @Test
    void 초대_토큰을_발급하고_해시만_저장에_전달한다() {
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);

        InvitationService.PendingInvitation invitation = service.prepare(USER_ID, SendType.INITIAL);

        assertThat(invitation.token()).matches("[A-Za-z0-9_-]{43}");
        assertThat(Base64.getUrlDecoder().decode(invitation.token())).hasSize(32);
        assertThat(invitation.tokenHash()).isEqualTo(SecureTokens.hash(invitation.token())).isNotEqualTo(invitation.token());
        assertThat(invitation.recipientEmail()).isEqualTo(EMAIL);
        assertThat(invitation.leaseUntil()).isEqualTo(NOW.plusSeconds(300));
        assertThat(invitation.toString()).doesNotContain(invitation.token(), EMAIL);
        verify(repository).reserve(USER_ID, invitation.tokenHash(), SendType.INITIAL, NOW, NOW.plusSeconds(300), NOW.plusSeconds(60));
    }

    @Test
    void 무작위_토큰은_발급할_때마다_달라진다() {
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);

        assertThat(service.prepare(USER_ID, SendType.INITIAL).token()).isNotEqualTo(service.prepare(USER_ID, SendType.INITIAL).token());
    }

    @Test
    void 토큰_해시는_기존_SHA256_Base64url_형식을_유지한다() {
        assertThat(SecureTokens.hash("abc")).isEqualTo("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
    }

    @Test
    void 저장에_실패하면_원문_토큰을_반환하지_않는다() {
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60))))
                .thenThrow(new IllegalStateException("저장 실패"));

        assertThatThrownBy(() -> service.prepare(USER_ID, SendType.INITIAL)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 이미_해제된_계정에는_초대를_발급하거나_발송하지_않는다() {
        when(repository.unlinkGoogle(USER_ID, admin.userId()))
                .thenThrow(new ApiException(AuthErrorCode.USER_ALREADY_UNLINKED));
        assertThatThrownBy(() -> service.unlinkGoogle(USER_ID, admin)).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.USER_ALREADY_UNLINKED);
        verifyNoInteractions(mail);
        verify(repository).unlinkGoogle(USER_ID, admin.userId());
        org.mockito.Mockito.verifyNoMoreInteractions(repository);
    }

    @Test
    void 비활성_회원은_연결만_해제하고_초대를_보내지_않는다() {
        when(repository.unlinkGoogle(USER_ID, admin.userId())).thenReturn(false);
        assertThat(service.unlinkGoogle(USER_ID, admin)).isFalse();
        verifyNoInteractions(mail);
    }

    @Test
    void 연결_해제_후_발송_실패해도_해제를_반복하지_않는다() {
        when(repository.unlinkGoogle(USER_ID, admin.userId())).thenReturn(true);
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);
        MailResult failure = MailResult.failed("MAIL_SEND_FAILED");
        when(mail.send(any())).thenReturn(failure);
        assertThat(service.unlinkGoogle(USER_ID, admin)).isFalse();
        verify(repository).unlinkGoogle(USER_ID, admin.userId());
        verify(mail).send(any());
        verify(repository).complete(eq(USER_ID), anyString(), eq(EMAIL), eq(admin.userId()),
                eq(SendType.INITIAL), eq(failure), eq(NOW));
    }

    @Test
    void 연결_해제_후_저장에_성공한_초대만_발송_성공으로_반환한다() {
        when(repository.unlinkGoogle(USER_ID, admin.userId())).thenReturn(true);
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.INITIAL), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);
        when(mail.send(any())).thenReturn(MailResult.sent());
        when(repository.complete(eq(USER_ID), anyString(), eq(EMAIL), eq(admin.userId()),
                eq(SendType.INITIAL), eq(MailResult.sent()), eq(NOW))).thenReturn(true);
        assertThat(service.unlinkGoogle(USER_ID, admin)).isTrue();
        verify(mail).send(any());
    }

    @Test
    void 일반_회원은_재발송을_요청할_수_없다() {
        assertThatThrownBy(() -> service.resend(USER_ID, new AuthenticatedMember("usr_general", "일반", "GENERAL")))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(CommonErrorCode.FORBIDDEN);
        verifyNoInteractions(repository, mail);
    }

    @Test
    void 재발송_예약이_거부되면_메일을_보내지_않는다() {
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.RESEND), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60))))
                .thenThrow(new ApiException(AuthErrorCode.INVITATION_RESEND_TOO_SOON));
        assertThatThrownBy(() -> service.resend(USER_ID, admin)).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.INVITATION_RESEND_TOO_SOON);
        verifyNoInteractions(mail);
    }

    @Test
    void 수락_여부를_모르면_자동_재발송하지_않고_결과를_기록한다() {
        when(repository.reserve(eq(USER_ID), anyString(), eq(SendType.RESEND), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);
        when(mail.send(org.mockito.ArgumentMatchers.any())).thenThrow(new IllegalStateException("test"));
        assertThatThrownBy(() -> service.resend(USER_ID, admin)).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.MAIL_SEND_FAILED);
        verify(mail).send(org.mockito.ArgumentMatchers.any());
        verify(repository).complete(eq(USER_ID), anyString(), eq(EMAIL), eq(admin.userId()),
                eq(SendType.RESEND), eq(MailResult.unknown()), eq(NOW));
    }
}
