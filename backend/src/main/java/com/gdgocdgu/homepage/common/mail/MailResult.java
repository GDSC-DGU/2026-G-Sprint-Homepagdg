package com.gdgocdgu.homepage.common.mail;

/** 메일 서버의 수락 여부와 실패 사유. */
public record MailResult(Status status, String errorCode) {

    public enum Status {
        SENT, FAILED, UNKNOWN
    }

    public static MailResult sent() {
        return new MailResult(Status.SENT, null);
    }

    public static MailResult failed(String errorCode) {
        return new MailResult(Status.FAILED, errorCode);
    }

    public static MailResult unknown() {
        return new MailResult(Status.UNKNOWN, "MAIL_SEND_UNCONFIRMED");
    }
}
