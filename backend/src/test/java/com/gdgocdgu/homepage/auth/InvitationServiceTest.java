package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.security.SecureTokens;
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
    private final InvitationService service = new InvitationService(repository, Clock.fixed(NOW, ZoneOffset.UTC));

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
        when(repository.reserveInitial(eq(USER_ID), anyString(), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);

        InvitationService.PendingInvitation invitation = service.prepareInitial(USER_ID);

        assertThat(invitation.token()).matches("[A-Za-z0-9_-]{43}");
        assertThat(Base64.getUrlDecoder().decode(invitation.token())).hasSize(32);
        assertThat(invitation.tokenHash()).isEqualTo(SecureTokens.hash(invitation.token())).isNotEqualTo(invitation.token());
        assertThat(invitation.recipientEmail()).isEqualTo(EMAIL);
        assertThat(invitation.leaseUntil()).isEqualTo(NOW.plusSeconds(300));
        assertThat(invitation.toString()).doesNotContain(invitation.token(), EMAIL);
        verify(repository).reserveInitial(USER_ID, invitation.tokenHash(), NOW, NOW.plusSeconds(300), NOW.plusSeconds(60));
    }

    @Test
    void 무작위_토큰은_발급할_때마다_달라진다() {
        when(repository.reserveInitial(eq(USER_ID), anyString(), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60)))).thenReturn(EMAIL);

        assertThat(service.prepareInitial(USER_ID).token()).isNotEqualTo(service.prepareInitial(USER_ID).token());
    }

    @Test
    void 토큰_해시는_기존_SHA256_Base64url_형식을_유지한다() {
        assertThat(SecureTokens.hash("abc")).isEqualTo("ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0");
    }

    @Test
    void 저장에_실패하면_원문_토큰을_반환하지_않는다() {
        when(repository.reserveInitial(eq(USER_ID), anyString(), eq(NOW),
                eq(NOW.plusSeconds(300)), eq(NOW.plusSeconds(60))))
                .thenThrow(new IllegalStateException("저장 실패"));

        assertThatThrownBy(() -> service.prepareInitial(USER_ID)).isInstanceOf(IllegalStateException.class);
    }
}
