package com.gdgocdgu.homepage.common.mail;

/**
 * 수신자 한 명에게 보낼 메일.
 *
 * @param body     일반 글자 본문. HTML을 못 보는 메일 앱에서도 읽을 수 있게 항상 넣는다.
 * @param htmlBody 굵은 글씨처럼 서식이 있는 본문. 없으면 null
 */
public record MailMessage(String recipient, String subject, String body, String htmlBody) {

    public MailMessage(String recipient, String subject, String body) {
        this(recipient, subject, body, null);
    }

    @Override
    public String toString() {
        return "MailMessage[redacted]";
    }
}
