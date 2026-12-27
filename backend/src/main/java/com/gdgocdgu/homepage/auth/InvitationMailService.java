package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.mail.MailMessage;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.mail.MailSender;
import java.net.URI;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/** 초대 메일의 내용을 만들고 공통 메일 발송 기능을 호출한다. */
@Service
class InvitationMailService {

    private final MailSender mailSender;
    private final Clock clock;
    private final String frontendBaseUrl;

    InvitationMailService(MailSender mailSender, Clock clock,
                          @Value("${app.auth.invitation-frontend-base-url:}") String frontendBaseUrl) {
        this.mailSender = mailSender;
        this.clock = clock;
        this.frontendBaseUrl = frontendBaseUrl;
    }

    MailResult send(InvitationService.PendingInvitation invitation) {
        if (!validFrontendUrl() || !invitation.leaseUntil().isAfter(clock.instant())) {
            return MailResult.failed("MAIL_SEND_FAILED");
        }
        String baseUrl = frontendBaseUrl.endsWith("/")
                ? frontendBaseUrl.substring(0, frontendBaseUrl.length() - 1) : frontendBaseUrl;
        String link = baseUrl + "/invite#invitationToken=" + invitation.token();
        String body = """
                안녕하세요, GDGoC DGU입니다.

                아래 초대 링크에서 Google 계정을 연결해 주세요.
                이 링크는 발송 후 72시간 동안 한 번 사용할 수 있습니다.

                %s
                """.formatted(link);
        return mailSender.send(new MailMessage(invitation.recipientEmail(), "[GDGoC DGU] Google 계정 연결 안내", body));
    }

    private boolean validFrontendUrl() {
        try {
            URI uri = URI.create(frontendBaseUrl);
            return ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
                    && uri.getHost() != null && uri.getUserInfo() == null
                    && uri.getQuery() == null && uri.getFragment() == null
                    && (uri.getPath().isEmpty() || "/".equals(uri.getPath()));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
