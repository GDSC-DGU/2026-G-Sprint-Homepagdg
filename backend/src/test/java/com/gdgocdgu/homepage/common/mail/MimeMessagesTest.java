package com.gdgocdgu.homepage.common.mail;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import org.junit.jupiter.api.Test;

class MimeMessagesTest {

    @Test
    void HTML이_없으면_일반_글자_메일이다() throws Exception {
        MimeMessage message = roundTrip(new MailMessage("a@dgu.ac.kr", "제목", "본문"));

        assertThat(message.isMimeType("text/plain")).isTrue();
        assertThat(message.getContent().toString()).contains("본문");
    }

    @Test
    void HTML이_있으면_일반_글자_뒤에_함께_넣는다() throws Exception {
        MimeMessage message = roundTrip(new MailMessage("a@dgu.ac.kr", "제목", "합격", "<strong>합격</strong>"));

        assertThat(message.isMimeType("multipart/alternative")).isTrue();
        MimeMultipart parts = (MimeMultipart) message.getContent();
        assertThat(parts.getCount()).isEqualTo(2);
        assertThat(parts.getBodyPart(0).isMimeType("text/plain")).isTrue();
        assertThat(parts.getBodyPart(0).getContent().toString()).isEqualTo("합격");
        assertThat(parts.getBodyPart(1).isMimeType("text/html")).isTrue();
        assertThat(parts.getBodyPart(1).getContent().toString()).isEqualTo("<strong>합격</strong>");
    }

    private static MimeMessage roundTrip(MailMessage mail) throws Exception {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        MimeMessages.create("club@dgu.ac.kr", mail).writeTo(bytes);
        return new MimeMessage(null, new ByteArrayInputStream(bytes.toByteArray()));
    }
}
