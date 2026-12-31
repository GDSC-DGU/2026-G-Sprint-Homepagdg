package com.gdgocdgu.homepage.common.mail;

import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Session;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/** 한글 제목과 본문을 UTF-8 MIME 메시지로 변환한다. */
final class MimeMessages {

    private MimeMessages() {
    }

    static MimeMessage create(String sender, MailMessage mail) throws MessagingException {
        if (mail == null || mail.subject() == null || mail.subject().isBlank()
                || mail.subject().chars().anyMatch(Character::isISOControl) || mail.body() == null) {
            throw new MessagingException("메일 내용이 올바르지 않습니다.");
        }
        InternetAddress from = singleAddress(sender);
        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
        message.setFrom(from);
        message.setReplyTo(new InternetAddress[]{from});
        message.setRecipient(Message.RecipientType.TO, singleAddress(mail.recipient()));
        message.setSubject(mail.subject(), StandardCharsets.UTF_8.name());
        if (mail.htmlBody() == null) {
            message.setText(mail.body(), StandardCharsets.UTF_8.name());
        } else {
            message.setContent(alternative(mail));
        }
        message.saveChanges();
        return message;
    }

    /** 메일 앱은 읽을 수 있는 마지막 형식을 보여주므로 HTML을 뒤에 둔다. */
    private static MimeMultipart alternative(MailMessage mail) throws MessagingException {
        MimeBodyPart text = new MimeBodyPart();
        text.setText(mail.body(), StandardCharsets.UTF_8.name());
        MimeBodyPart html = new MimeBodyPart();
        html.setText(mail.htmlBody(), StandardCharsets.UTF_8.name(), "html");
        return new MimeMultipart("alternative", text, html);
    }

    private static InternetAddress singleAddress(String address) throws AddressException {
        if (address == null || address.isBlank() || address.chars().anyMatch(Character::isISOControl)) {
            throw new AddressException("메일 주소가 올바르지 않습니다.");
        }
        InternetAddress parsed = new InternetAddress(address, true);
        parsed.validate();
        if (parsed.isGroup() || !address.equals(parsed.getAddress()) || parsed.getPersonal() != null) {
            throw new AddressException("수신 및 발신 주소는 이메일 주소 하나만 허용합니다.");
        }
        return parsed;
    }
}
