package com.gdgocdgu.homepage.common.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

class MailpitMailSenderTest {

    private final JavaMailSender client = mock(JavaMailSender.class);
    private final MailpitMailSender sender = new MailpitMailSender(client, "no-reply@example.test");
    private final MailMessage mail = new MailMessage("member@example.test", "테스트", "내용");

    @Test
    void 로컬_메일은_Mailpit에_전달한다() {
        assertThat(sender.send(mail)).isEqualTo(MailResult.sent());
        verify(client).send(any(MimeMessage.class));
    }

    @Test
    void 로컬_메일_전달_실패는_수락_여부_불명으로_처리한다() {
        doThrow(new MailSendException("test")).when(client).send(any(MimeMessage.class));
        assertThat(sender.send(mail)).isEqualTo(MailResult.unknown());
    }
}
