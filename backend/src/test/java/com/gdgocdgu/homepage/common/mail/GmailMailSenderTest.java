package com.gdgocdgu.homepage.common.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withException;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import jakarta.mail.Message;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Properties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

class GmailMailSenderTest {

    private static final String BASE_URL = "https://gmail.example.test";
    private static final String FROM = "club@example.test";
    private static final MailMessage MAIL = new MailMessage("member@example.test", "테스트 초대 메일", "초대 링크 안내입니다.");
    private final ObjectMapper mapper = JsonMapper.builder().build();
    private MockRestServiceServer server;
    private RestClient client;
    private GmailMailSender sender;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE_URL);
        server = MockRestServiceServer.bindTo(builder).build();
        client = builder.build();
        sender = new GmailMailSender(client, FROM, () -> "test-access-token", mapper);
    }

    @Test
    void Gmail에_UTF8_MIME_메일을_전송한다() {
        server.expect(requestTo(BASE_URL + "/gmail/v1/users/me/messages/send"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer test-access-token"))
                .andExpect(request -> {
                    String json = ((MockClientHttpRequest) request).getBodyAsString();
                    String raw = mapper.readTree(json).path("raw").asString();
                    try {
                        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()),
                                new ByteArrayInputStream(Base64.getUrlDecoder().decode(raw)));
                        assertThat(message.getFrom()[0].toString()).isEqualTo(FROM);
                        assertThat(message.getReplyTo()[0].toString()).isEqualTo(FROM);
                        assertThat(message.getRecipients(Message.RecipientType.TO)[0].toString()).isEqualTo(MAIL.recipient());
                        assertThat(message.getSubject()).isEqualTo(MAIL.subject());
                        assertThat(message.getContent().toString()).contains(MAIL.body());
                    } catch (Exception e) {
                        throw new AssertionError(e);
                    }
                })
                .andRespond(withStatus(HttpStatus.OK).contentType(MediaType.APPLICATION_JSON).body("{\"id\":\"test-message\"}"));

        assertThat(sender.send(MAIL)).isEqualTo(MailResult.sent());
        server.verify();
    }

    @ParameterizedTest
    @CsvSource({"401,MAIL_AUTH_FAILED", "403,MAIL_AUTH_FAILED", "400,MAIL_SEND_FAILED", "429,MAIL_RATE_LIMITED"})
    void Gmail이_명시적으로_거절한_경우_실패를_반환한다(int status, String errorCode) {
        server.expect(requestTo(BASE_URL + "/gmail/v1/users/me/messages/send"))
                .andRespond(withStatus(HttpStatus.valueOf(status)).body("{}"));

        assertThat(sender.send(MAIL)).isEqualTo(MailResult.failed(errorCode));
        server.verify();
    }

    @Test
    void Gmail의_403_할당량_오류를_인증_실패와_구분한다() {
        server.expect(requestTo(BASE_URL + "/gmail/v1/users/me/messages/send"))
                .andRespond(withStatus(HttpStatus.FORBIDDEN).body("""
                        {"error":{"errors":[{"reason":"userRateLimitExceeded"}]}}
                        """));

        assertThat(sender.send(MAIL)).isEqualTo(MailResult.failed("MAIL_RATE_LIMITED"));
        server.verify();
    }

    @ParameterizedTest
    @CsvSource({"408", "500", "503"})
    void 시간_초과와_서버_오류는_수락_여부_불명으로_처리한다(int status) {
        server.expect(requestTo(BASE_URL + "/gmail/v1/users/me/messages/send"))
                .andRespond(withStatus(HttpStatus.valueOf(status)));

        assertThat(sender.send(MAIL)).isEqualTo(MailResult.unknown());
        server.verify();
    }

    @Test
    void 메일_발송_중_연결이_끊겨도_자동_재발송하지_않는다() {
        server.expect(requestTo(BASE_URL + "/gmail/v1/users/me/messages/send"))
                .andRespond(withException(new IOException("test connection failure")));

        assertThat(sender.send(MAIL)).isEqualTo(MailResult.unknown());
        server.verify();
    }

    @Test
    void 인증값_미설정이나_갱신_실패는_발송_호출_전에_실패한다() {
        assertThat(new GmailMailSender(client, FROM, null, mapper).send(MAIL))
                .isEqualTo(MailResult.failed("MAIL_AUTH_FAILED"));
        GmailMailSender broken = new GmailMailSender(client, FROM, () -> { throw new IOException("test"); }, mapper);
        assertThat(broken.send(MAIL)).isEqualTo(MailResult.failed("MAIL_AUTH_FAILED"));
        server.verify();
    }

    @Test
    void 수신자와_제목에_잘못된_헤더가_포함되면_발송하지_않는다() {
        assertThat(sender.send(new MailMessage("member@example.test\r\nBcc: other@example.test", "테스트", "본문")))
                .isEqualTo(MailResult.failed("INVALID_EMAIL"));
        assertThat(sender.send(new MailMessage("member@example.test", "테스트\r\nBcc: other@example.test", "본문")))
                .isEqualTo(MailResult.failed("MAIL_SEND_FAILED"));
        server.verify();
    }
}
