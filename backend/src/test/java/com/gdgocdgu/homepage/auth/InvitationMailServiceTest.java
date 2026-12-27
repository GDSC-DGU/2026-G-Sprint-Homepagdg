package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.mail.MailMessage;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.mail.MailSender;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class InvitationMailServiceTest {

    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private static final InvitationService.PendingInvitation INVITATION = new InvitationService.PendingInvitation(
            "usr_test", "member@example.test", "test-token", "test-hash", NOW.plusSeconds(300));
    private final MailSender sender = mock(MailSender.class);

    @Test
    void 초대_메일에_환경별_주소와_원문_초대_토큰을_넣는다() {
        when(sender.send(any(MailMessage.class))).thenReturn(MailResult.sent());
        InvitationMailService service = new InvitationMailService(sender, CLOCK, "https://frontend.example.test/");

        assertThat(service.send(INVITATION)).isEqualTo(MailResult.sent());
        ArgumentCaptor<MailMessage> captor = ArgumentCaptor.forClass(MailMessage.class);
        verify(sender).send(captor.capture());
        MailMessage mail = captor.getValue();
        assertThat(mail.recipient()).isEqualTo(INVITATION.recipientEmail());
        assertThat(mail.body()).contains("https://frontend.example.test/invite#invitationToken=test-token", "72시간")
                .doesNotContain(INVITATION.tokenHash());
        assertThat(mail.toString()).doesNotContain(INVITATION.token(), INVITATION.recipientEmail());
    }

    @Test
    void 발송_예약이_만료되었으면_메일을_보내지_않는다() {
        InvitationMailService service = new InvitationMailService(sender, CLOCK, "https://frontend.example.test");
        InvitationService.PendingInvitation expired = new InvitationService.PendingInvitation(
                "usr_test", "member@example.test", "test-token", "test-hash", NOW);

        assertThat(service.send(expired)).isEqualTo(MailResult.failed("MAIL_SEND_FAILED"));
        verifyNoInteractions(sender);
    }

    @Test
    void 초대_주소가_유효하지_않으면_발송하지_않는다() {
        InvitationMailService service = new InvitationMailService(sender, CLOCK, "not-a-url");
        assertThat(service.send(INVITATION)).isEqualTo(MailResult.failed("MAIL_SEND_FAILED"));
        verifyNoInteractions(sender);
    }

    @Test
    void 공통_메일_발송의_수락_여부_불명_결과를_그대로_전달한다() {
        when(sender.send(any(MailMessage.class))).thenReturn(MailResult.unknown());
        InvitationMailService service = new InvitationMailService(sender, CLOCK, "https://frontend.example.test");
        assertThat(service.send(INVITATION)).isEqualTo(MailResult.unknown());
    }
}
