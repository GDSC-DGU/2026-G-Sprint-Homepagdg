package com.gdgocdgu.homepage.common.mail;

/** 수신자 한 명에게 보낼 메일. */
public record MailMessage(String recipient, String subject, String body) {
    @Override
    public String toString() {
        return "MailMessage[redacted]";
    }
}
