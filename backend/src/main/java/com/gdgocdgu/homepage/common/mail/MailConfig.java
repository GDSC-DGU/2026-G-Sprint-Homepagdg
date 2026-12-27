package com.gdgocdgu.homepage.common.mail;

import com.google.auth.oauth2.AccessToken;
import com.google.auth.oauth2.UserCredentials;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Properties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

/** 환경별 공통 메일 발송 구현을 선택한다. */
@Configuration(proxyBeanMethods = false)
class MailConfig {

    @Bean
    MailSender commonMailSender(@Value("${app.mail.mode:disabled}") String mode,
                          @Value("${app.mail.from-address:}") String sender,
                          @Value("${app.mail.mailpit-host:localhost}") String host,
                          @Value("${app.mail.mailpit-port:1025}") int port,
                          @Value("${GMAIL_OAUTH_CLIENT_ID:}") String clientId,
                          @Value("${GMAIL_OAUTH_CLIENT_SECRET:}") String clientSecret,
                          @Value("${GMAIL_OAUTH_REFRESH_TOKEN:}") String refreshToken,
                          ObjectMapper objectMapper) {
        return switch (mode) {
            case "gmail" -> new GmailMailSender(gmailClient(), sender, tokenProvider(clientId, clientSecret, refreshToken), objectMapper);
            case "mailpit" -> new MailpitMailSender(mailpitClient(host, port), sender);
            case "disabled" -> message -> MailResult.failed("MAIL_SEND_FAILED");
            default -> throw new IllegalStateException("app.mail.mode 설정이 올바르지 않습니다.");
        };
    }

    private RestClient gmailClient() {
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(15));
        return RestClient.builder().baseUrl("https://gmail.googleapis.com").requestFactory(factory).build();
    }

    private GmailMailSender.AccessTokenProvider tokenProvider(String clientId, String clientSecret, String refreshToken) {
        if (clientId.isBlank() || clientSecret.isBlank() || refreshToken.isBlank()) {
            // 메일 설정 전에도 기존 기능은 실행할 수 있다.
            return null;
        }
        UserCredentials credentials = UserCredentials.newBuilder()
                .setClientId(clientId)
                .setClientSecret(clientSecret)
                .setRefreshToken(refreshToken)
                .build();
        return () -> {
            credentials.refreshIfExpired();
            AccessToken token = credentials.getAccessToken();
            return token == null ? null : token.getTokenValue();
        };
    }

    private JavaMailSenderImpl mailpitClient(String host, int port) {
        JavaMailSenderImpl client = new JavaMailSenderImpl();
        client.setHost(host);
        client.setPort(port);
        Properties properties = client.getJavaMailProperties();
        properties.setProperty("mail.smtp.connectiontimeout", "5000");
        properties.setProperty("mail.smtp.timeout", "15000");
        properties.setProperty("mail.smtp.writetimeout", "15000");
        return client;
    }
}
