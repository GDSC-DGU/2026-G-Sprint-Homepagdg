package com.gdgocdgu.homepage.common.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.MimeMessage;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;

/** 로컬에서는 Gmail 대신 Mailpit에 테스트 메일을 전달한다. */
final class MailpitMailSender implements MailSender {

    private final JavaMailSender client;
    private final String sender;

    MailpitMailSender(JavaMailSender client, String sender) {
        this.client = client;
        this.sender = sender;
    }

    @Override
    public MailResult send(MailMessage mail) {
        MimeMessage message;
        try {
            message = MimeMessages.create(sender, mail);
        } catch (AddressException e) {
            return MailResult.failed("INVALID_EMAIL");
        } catch (MessagingException e) {
            return MailResult.failed("MAIL_SEND_FAILED");
        }
        try {
            client.send(message);
            return MailResult.sent();
        } catch (MailException e) {
            return MailResult.unknown();
        }
    }
}
