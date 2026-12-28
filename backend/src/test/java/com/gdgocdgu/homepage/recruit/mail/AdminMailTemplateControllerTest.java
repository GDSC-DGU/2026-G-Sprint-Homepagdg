package com.gdgocdgu.homepage.recruit.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.common.mail.MailMessage;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.mail.MailSender;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** 메일 템플릿 API를 에뮬레이터의 실제 문서와 로그인 세션으로 확인한다. 메일은 보내지 않는다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminMailTemplateControllerTest {

    private static final String LIST = "/api/v1/admin/mail-templates";
    private static final String DOC_PASS = LIST + "/DOC_PASS";
    private static final String TEST = DOC_PASS + "/test";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    @MockitoBean
    MailSender mailSender;

    private String admin;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        admin = AuthTestSessions.adminBearer(firestore);
        when(mailSender.send(any())).thenReturn(MailResult.sent());
    }

    @Test
    void 저장할_때마다_버전이_오르고_사본이_남는다() throws Exception {
        send(get(LIST)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.templates").isEmpty())
                .andExpect(jsonPath("$.data.variables.length()").value(7))
                .andExpect(jsonPath("$.data.variables[0].key").value("name"))
                .andExpect(jsonPath("$.data.variables[0].label").value("이름"));

        save(DOC_PASS, "첫 제목", "{{name}}님").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.key").value("DOC_PASS"))
                .andExpect(jsonPath("$.data.version").value(1));
        save(DOC_PASS, "새 제목", "면접: {{interviewAt}}").andExpect(jsonPath("$.data.version").value(2));

        send(get(LIST)).andExpect(jsonPath("$.data.templates.length()").value(1))
                .andExpect(jsonPath("$.data.templates[0].subject").value("새 제목"))
                .andExpect(jsonPath("$.data.templates[0].version").value(2))
                .andExpect(jsonPath("$.data.templates[0].updatedAt").isNotEmpty());
        DocumentSnapshot first = FirestoreFutures.await(firestore.document("mailTemplates/DOC_PASS/versions/1").get());
        assertThat(first.getString("subject")).isEqualTo("첫 제목");
        assertThat(first.getString("updatedBy")).isEqualTo("test-admin");
    }

    @Test
    void 잘못된_템플릿은_저장하지_않는다() throws Exception {
        save(DOC_PASS, "제목", "{{phone}}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("UNKNOWN_VARIABLE"))
                .andExpect(jsonPath("$.message").value("사용할 수 없는 변수가 있습니다: {{phone}}"));
        save(LIST + "/DOC_FAIL", "제목", "{{interviewAt}}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("UNKNOWN_VARIABLE"));
        for (String[] input : List.of(new String[]{" ", "본문"}, new String[]{"제목", " "},
                new String[]{"가".repeat(101), "본문"}, new String[]{"제목", "가".repeat(5001)},
                new String[]{"제\\n목", "본문"})) {
            save(DOC_PASS, input[0], input[1]).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        save(LIST + "/UNKNOWN", "제목", "본문").andExpect(status().isNotFound());

        send(get(LIST)).andExpect(jsonPath("$.data.templates").isEmpty());
    }

    @Test
    void 테스트_메일은_예시_값으로_운영진_본인에게_간다() throws Exception {
        saveAdminEmail("Kim.admin@dgu.ac.kr");
        save(DOC_PASS, "{{name}}님 안내", "**합격** {{cohort}}");

        send(post(TEST).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.sentTo").value("ki***@dgu.ac.kr"))
                .andExpect(jsonPath("$.data.sentAt").isNotEmpty());

        MailMessage mail = sentMail();
        assertThat(mail.recipient()).isEqualTo("kim.admin@dgu.ac.kr");
        assertThat(mail.subject()).isEqualTo("예시 지원자님 안내");
        assertThat(mail.body()).isEqualTo("합격 5기");
        assertThat(mail.htmlBody()).isEqualTo("<strong>합격</strong> 5기");
    }

    @Test
    void 샘플_지원서를_주면_그_값으로_채우고_지원자에게는_보내지_않는다() throws Exception {
        saveAdminEmail("admin@dgu.ac.kr");
        saveApplication();
        save(DOC_PASS, "{{name}}", "{{major}}|{{email}}|{{cohort}}|{{appliedAt}}|{{interviewAt}}|{{interviewLocation}}");

        sendTest("a_1").andExpect(status().isOk());

        MailMessage mail = sentMail();
        assertThat(mail.recipient()).isEqualTo("admin@dgu.ac.kr");
        assertThat(mail.subject()).isEqualTo("홍길동");
        assertThat(mail.body())
                .isEqualTo("컴퓨터AI학부|hong@dgu.ac.kr|6기|2027.02.25 (목)|2027.03.10 (수) 14:00|신공학관 3층");
        DocumentSnapshot app = FirestoreFutures.await(firestore.document("applications/a_1").get());
        assertThat(app.getString("stages.DOCUMENT.mailStatus")).isEqualTo("NOT_SENT");
        assertThat(app.getBoolean("stages.DOCUMENT.resultFixed")).isFalse();
    }

    @Test
    void 템플릿이나_샘플_지원서가_없으면_404다() throws Exception {
        saveAdminEmail("admin@dgu.ac.kr");
        sendTest("a_1").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("템플릿을 찾을 수 없습니다."));
        save(DOC_PASS, "제목", "본문");
        for (String aid : List.of("a_404", "a_1/reviews/x", "")) {
            sendTest(aid).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        }
        verify(mailSender, never()).send(any());
    }

    @Test
    void 메일을_보내지_못하면_이유를_구분해_알린다() throws Exception {
        save(DOC_PASS, "제목", "본문");
        send(post(TEST)).andExpect(status().isBadGateway()).andExpect(jsonPath("$.code").value("MAIL_SEND_FAILED"));
        verify(mailSender, never()).send(any());

        saveAdminEmail("admin@dgu.ac.kr");
        when(mailSender.send(any())).thenReturn(MailResult.failed("MAIL_AUTH_FAILED"));
        send(post(TEST)).andExpect(status().isBadGateway()).andExpect(jsonPath("$.code").value("MAIL_AUTH_FAILED"));
        when(mailSender.send(any())).thenReturn(MailResult.unknown());
        send(post(TEST)).andExpect(status().isBadGateway()).andExpect(jsonPath("$.code").value("MAIL_SEND_FAILED"));
    }

    @Test
    void 운영진만_쓸_수_있다() throws Exception {
        mockMvc.perform(get(LIST)).andExpect(status().isUnauthorized());
        admin = AuthTestSessions.generalBearer(firestore);
        send(get(LIST)).andExpect(status().isForbidden());
        save(DOC_PASS, "제목", "본문").andExpect(status().isForbidden());
        send(post(TEST)).andExpect(status().isForbidden());
    }

    private ResultActions send(MockHttpServletRequestBuilder request) throws Exception {
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, admin));
    }

    private ResultActions save(String path, String subject, String body) throws Exception {
        return send(put(path).contentType(MediaType.APPLICATION_JSON)
                .content("{\"subject\":\"" + subject + "\",\"bodyMarkdown\":\"" + body + "\"}"));
    }

    private ResultActions sendTest(String aid) throws Exception {
        return send(post(TEST).contentType(MediaType.APPLICATION_JSON).content("{\"sampleAid\":\"" + aid + "\"}"));
    }

    private MailMessage sentMail() {
        ArgumentCaptor<MailMessage> mail = ArgumentCaptor.forClass(MailMessage.class);
        verify(mailSender).send(mail.capture());
        return mail.getValue();
    }

    private void saveAdminEmail(String email) {
        FirestoreFutures.await(firestore.document("users/test-admin").update("email", email));
    }

    private void saveApplication() {
        FirestoreFutures.await(firestore.document("recruitments/rct_6").set(Map.of("cohort", 6, "status", "CLOSED",
                "applyStartAt", time("2027-02-20T00:00:00Z"), "applyEndAt", time("2027-03-01T00:00:00Z"))));
        Map<String, Object> doc = new HashMap<>();
        doc.put("rid", "rct_6");
        doc.put("formVersion", 1);
        doc.put("applicant", Map.of("name", "홍길동", "studentId", "2023123456", "major", "컴퓨터AI학부",
                "email", "hong@dgu.ac.kr", "phone", "010-0000-0000"));
        doc.put("submittedAt", time("2027-02-25T05:10:00Z"));
        doc.put("deleted", false);
        doc.put("scoring", Map.of("status", "PENDING"));
        doc.put("stages", Map.of(
                "DOCUMENT", Map.of("result", "PASS", "resultFixed", false, "mailStatus", "NOT_SENT"),
                "INTERVIEW", Map.of("result", "PENDING", "resultFixed", false, "mailStatus", "NOT_SENT",
                        "interview", Map.of("startAt", time("2027-03-10T05:00:00Z"), "durationMin", 30,
                                "location", "신공학관 3층", "interviewerIds", List.of("usr_001")))));
        DocumentReference ref = firestore.document("applications/a_1");
        FirestoreFutures.await(ref.set(doc));
    }

    private static Timestamp time(String iso) {
        return Timestamp.parseTimestamp(iso);
    }
}
