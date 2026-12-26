package com.gdgocdgu.homepage.common.mail;

/** AUTH와 RCT에서 함께 사용하는 메일 발송 기능. */
public interface MailSender {

    MailResult send(MailMessage message);
}
