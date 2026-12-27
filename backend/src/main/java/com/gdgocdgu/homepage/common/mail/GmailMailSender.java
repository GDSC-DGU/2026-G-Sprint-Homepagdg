package com.gdgocdgu.homepage.common.mail;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Base64;
import java.util.Map;
import java.util.Set;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 동아리 Gmail 계정의 OAuth 인증으로 메일을 발송한다. */
final class GmailMailSender implements MailSender {

    private static final Set<String> RATE_LIMIT_REASONS = Set.of(
            "rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded", "quotaExceeded");

    private final RestClient client;
    private final String sender;
    private final AccessTokenProvider tokenProvider;
    private final ObjectMapper objectMapper;

    GmailMailSender(RestClient client, String sender, AccessTokenProvider tokenProvider, ObjectMapper objectMapper) {
        this.client = client;
        this.sender = sender;
        this.tokenProvider = tokenProvider;
        this.objectMapper = objectMapper;
    }

    @Override
    public MailResult send(MailMessage mail) {
        if (sender.isBlank() || tokenProvider == null) {
            return MailResult.failed("MAIL_AUTH_FAILED");
        }

        String raw;
        try {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            MimeMessages.create(sender, mail).writeTo(bytes);
            raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes.toByteArray());
        } catch (AddressException e) {
            return MailResult.failed("INVALID_EMAIL");
        } catch (MessagingException | IOException e) {
            return MailResult.failed("MAIL_SEND_FAILED");
        }

        String token;
        try {
            token = tokenProvider.get();
        } catch (IOException | RuntimeException e) {
            return MailResult.failed("MAIL_AUTH_FAILED");
        }
        if (token == null || token.isBlank()) {
            return MailResult.failed("MAIL_AUTH_FAILED");
        }

        try {
            return client.post()
                    .uri("/gmail/v1/users/me/messages/send")
                    .contentType(MediaType.APPLICATION_JSON)
                    .headers(headers -> headers.setBearerAuth(token))
                    .body(Map.of("raw", raw))
                    .exchange((request, response) -> classify(response.getStatusCode().value(), response.getBody()));
        } catch (RuntimeException e) {
            // 요청이 전달됐을 가능성이 있으므로 자동 재발송하지 않는다.
            return MailResult.unknown();
        }
    }

    private MailResult classify(int status, InputStream body) {
        if (status >= 200 && status < 300) {
            return MailResult.sent();
        }
        if (status == 429 || (status == 403 && isRateLimited(body))) {
            return MailResult.failed("MAIL_RATE_LIMITED");
        }
        if (status == 401 || status == 403) {
            return MailResult.failed("MAIL_AUTH_FAILED");
        }
        if (status == 408 || status >= 500) {
            return MailResult.unknown();
        }
        return MailResult.failed("MAIL_SEND_FAILED");
    }

    private boolean isRateLimited(InputStream body) {
        try {
            JsonNode errors = objectMapper.readTree(body).path("error").path("errors");
            for (JsonNode error : errors) {
                if (RATE_LIMIT_REASONS.contains(error.path("reason").asString(""))) {
                    return true;
                }
            }
        } catch (RuntimeException e) {
            // Gmail 오류 원문에는 개인정보가 섞일 수 있으므로 기록하지 않는다.
        }
        return false;
    }

    @FunctionalInterface
    interface AccessTokenProvider {
        String get() throws IOException;
    }
}
