package com.gdgocdgu.homepage.recruit.applicant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.mail.MailSender;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 회원 등록을 AUTH-010의 실제 등록 서비스와 에뮬레이터로 확인한다. 메일만 가짜다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_GOOGLE_SUB_FIELD=googleSub",
        "AUTH_IDENTITY_KEY_HMAC_SECRET=MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE=",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminMemberRegistrationControllerTest {

    static final String URL = "/api/v1/admin/recruitments/rct_5/members";
    static final String ALL = "{\"aids\":\"ALL_FINAL_PASS\"}";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    @MockitoBean
    MailSender mailSender;

    @BeforeEach
    void 확정된_회차와_합격자를_준비한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        when(mailSender.send(any())).thenReturn(MailResult.sent());
        saveRecruitment(true);
        saveApplication("a_1", "hong@dgu.ac.kr", "2020111111", "PASS", "PASS");
    }

    @Test
    void 최종_합격자만_일반_회원으로_등록하고_초대_메일을_보낸다() throws Exception {
        saveApplication("a_2", "kim@dgu.ac.kr", "2020222222", "PASS", "FAIL");
        saveApplication("a_3", "lee@dgu.ac.kr", "2020333333", "FAIL", "PENDING");

        register(ALL).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cohort").value(5))
                .andExpect(jsonPath("$.data.counts.created").value(1))
                .andExpect(jsonPath("$.data.counts.failed").value(0))
                .andExpect(jsonPath("$.data.items.length()").value(1))
                .andExpect(jsonPath("$.data.items[0].aid").value("a_1"))
                .andExpect(jsonPath("$.data.items[0].status").value("CREATED"))
                .andExpect(jsonPath("$.data.items[0].reason").hasJsonPath());

        QueryDocumentSnapshot user = user("2020111111");
        assertThat(user.getString("role")).isEqualTo("GENERAL");
        assertThat(user.getLong("cohort")).isEqualTo(5);
        assertThat(user.getString("email")).isEqualTo("hong@dgu.ac.kr");
        assertThat(app("a_1").getString("member.status")).isEqualTo("CREATED");
        assertThat(app("a_1").getString("member.userId")).isEqualTo(user.getId());
        assertThat(app("a_1").getTimestamp("member.registeredAt")).isNotNull();
        assertThat(app("a_2").get("member")).isNull();
        assertThat(FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").get())
                .getBoolean("membersRegistered")).isTrue();
        assertThat(history("a_1")).singleElement().satisfies(entry -> {
            assertThat(entry.getString("action")).isEqualTo("MEMBER_REGISTERED");
            assertThat(entry.getString("after")).isEqualTo("5기 일반 회원, 초대 메일 발송 완료");
        });
        verify(mailSender, times(1)).send(any());
    }

    @Test
    void 다시_요청하면_ALREADY_MEMBER이고_메일과_기록은_그대로다() throws Exception {
        register(ALL).andExpect(status().isOk());
        String userId = app("a_1").getString("member.userId");

        register(ALL).andExpect(jsonPath("$.data.counts.alreadyMember").value(1))
                .andExpect(jsonPath("$.data.items[0].userId").value(userId));
        assertThat(app("a_1").getString("member.status")).isEqualTo("CREATED");
        assertThat(history("a_1")).hasSize(1);
        verify(mailSender, times(1)).send(any());
    }

    @Test
    void 회원만_만들어지고_기록이_끊겼어도_다시_요청하면_이어진다() throws Exception {
        register(ALL).andExpect(status().isOk());
        String userId = app("a_1").getString("member.userId");
        Map<String, Object> cleared = new HashMap<>();
        cleared.put("member", null);
        update("a_1", cleared);

        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("ALREADY_MEMBER"))
                .andExpect(jsonPath("$.data.items[0].userId").value(userId));
        assertThat(app("a_1").getString("member.status")).isEqualTo("ALREADY_MEMBER");
        assertThat(app("a_1").getString("member.userId")).isEqualTo(userId);
    }

    @Test
    void 회원만_저장되고_초대가_나가지_않았으면_재시도할_때_알린다() throws Exception {
        register(ALL).andExpect(status().isOk());
        String userId = app("a_1").getString("member.userId");
        Map<String, Object> cleared = new HashMap<>();
        cleared.put("member", null);
        update("a_1", cleared);
        Map<String, Object> notInvited = new HashMap<>();
        notInvited.put("activeInvitationKey", null);
        FirestoreFutures.await(firestore.collection("users").document(userId).update(notInvited));

        register(ALL).andExpect(jsonPath("$.data.counts.invitationFailed").value(1))
                .andExpect(jsonPath("$.data.items[0].status").value("INVITATION_FAILED"))
                .andExpect(jsonPath("$.data.items[0].userId").value(userId));
        assertThat(app("a_1").getString("member.status")).isEqualTo("INVITATION_FAILED");

        // 사용자 관리에서 다시 보내거나 본인이 연결한 뒤에는 더 알리지 않는다.
        FirestoreFutures.await(firestore.collection("users").document(userId).update("googleSub", "sub"));
        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("ALREADY_MEMBER"));
    }

    @Test
    void 다른_회원과_겹친_이메일을_고치면_다시_등록할_수_있다() throws Exception {
        FirestoreFutures.await(firestore.collection("users").document("usr_old").set(
                Map.of("name", "기존", "email", "hong@dgu.ac.kr", "studentId", "2019000000", "isActive", true)));
        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("ALREADY_MEMBER"));
        assertThat(app("a_1").getString("member.userId")).isEqualTo("usr_old");

        update("a_1", Map.of("applicant.email", "new@dgu.ac.kr"));
        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("CREATED"));

        assertThat(app("a_1").getString("member.status")).isEqualTo("CREATED");
        assertThat(app("a_1").getString("member.userId")).isEqualTo(user("2020111111").getId());
        assertThat(history("a_1")).hasSize(2);
    }

    @Test
    void 같은_이메일의_기존_회원이_있으면_새로_만들지_않는다() throws Exception {
        FirestoreFutures.await(firestore.collection("users").document("usr_old")
                .set(Map.of("name", "기존", "email", "hong@dgu.ac.kr", "studentId", "2019000000", "role", "ADMIN")));

        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("ALREADY_MEMBER"))
                .andExpect(jsonPath("$.data.items[0].userId").value("usr_old"));
        verifyNoInteractions(mailSender);
    }

    @Test
    void 메일_발송에_실패해도_회원은_남고_INVITATION_FAILED다() throws Exception {
        when(mailSender.send(any())).thenReturn(MailResult.failed("MAIL_SEND_FAILED"));

        register(ALL).andExpect(jsonPath("$.data.counts.invitationFailed").value(1))
                .andExpect(jsonPath("$.data.items[0].status").value("INVITATION_FAILED"));
        assertThat(user("2020111111").getId()).isEqualTo(app("a_1").getString("member.userId"));
        assertThat(app("a_1").getString("member.status")).isEqualTo("INVITATION_FAILED");

        register(ALL).andExpect(jsonPath("$.data.items[0].status").value("INVITATION_FAILED"));
        assertThat(history("a_1")).hasSize(1);
        verify(mailSender, times(1)).send(any());
    }

    @Test
    void 고른_지원자_중_등록할_수_없는_사람은_사유와_함께_FAILED이고_나머지는_등록한다() throws Exception {
        saveApplication("a_2", "kim@dgu.ac.kr", "2020222222", "PASS", "FAIL");
        saveApplication("a_3", "lee@dgu.ac.kr", "잘못된학번", "PASS", "PASS");
        saveApplication("a_4", "park@dgu.ac.kr", "2020444444", "PASS", "PASS");
        update("a_4", Map.of("rid", "rct_4"));

        register("{\"aids\":[\"a_2\",\"a_3\",\"a_4\",\"a/b\",\"a_1\",\"a_1\"]}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.counts.created").value(1))
                .andExpect(jsonPath("$.data.counts.failed").value(4))
                .andExpect(jsonPath("$.data.items[0].reason").value("최종 합격자가 아닙니다."))
                .andExpect(jsonPath("$.data.items[1].reason").value("지원서의 이름 · 학번 · 이메일을 확인해주세요."))
                .andExpect(jsonPath("$.data.items[2].reason").value("지원서를 찾을 수 없습니다."))
                .andExpect(jsonPath("$.data.items[3].status").value("FAILED"))
                .andExpect(jsonPath("$.data.items[4].status").value("CREATED"));
        assertThat(app("a_3").get("member")).isNull();
    }

    @Test
    void 면접을_확정하지_않았으면_409이고_회차가_없으면_404다() throws Exception {
        saveRecruitment(false);
        register(ALL).andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"STAGE_NOT_CONFIRMED\","
                        + "\"message\":\"면접 결과를 먼저 확정해주세요.\"}"));

        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").delete());
        register(ALL).andExpect(status().isNotFound());
        verifyNoInteractions(mailSender);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"aids\":\"ALL\"}", "{\"aids\":[]}", "{\"aids\":[1]}", "{\"aids\":[null]}",
            "{\"aids\":{\"a\":1}}", "{\"aids\":null}"})
    void 대상이_올바르지_않으면_400이다(String body) throws Exception {
        register(body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void 운영진이_아니면_403이다() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(ALL)
                .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.generalBearer(firestore)))
                .andExpect(status().isForbidden());
        verifyNoInteractions(mailSender);
    }

    @Test
    void 회원으로_등록한_지원자는_확정을_해제해도_결과를_바꿀_수_없다() throws Exception {
        register(ALL).andExpect(status().isOk());
        saveRecruitment(false);

        for (String stage : List.of("DOCUMENT", "INTERVIEW")) {
            mockMvc.perform(patch("/api/v1/admin/recruitments/rct_5/results").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"stage\":\"" + stage + "\",\"changes\":[{\"aid\":\"a_1\",\"result\":\"FAIL\"}]}")
                            .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.skipped[0].reason").value("RESULT_FIXED"));
        }
        assertThat(app("a_1").getString("stages.INTERVIEW.result")).isEqualTo("PASS");
    }

    private ResultActions register(String body) throws Exception {
        return mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(body)
                .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)));
    }

    private void saveRecruitment(boolean interviewConfirmed) {
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").set(Map.of("cohort", 5,
                "status", "OPEN", "publishedFormVersion", 1,
                "applyStartAt", Timestamp.parseTimestamp("2000-01-01T00:00:00Z"),
                "applyEndAt", Timestamp.parseTimestamp("2000-02-01T00:00:00Z"),
                "stages", Map.of("DOCUMENT", Map.of("confirmed", interviewConfirmed),
                        "INTERVIEW", Map.of("confirmed", interviewConfirmed)))));
    }

    private void saveApplication(String aid, String email, String studentId, String document, String interview) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("rid", "rct_5");
        doc.put("applicant", Map.of("name", "홍길동", "email", email, "studentId", studentId));
        doc.put("submittedAt", Timestamp.parseTimestamp("2027-02-25T05:10:00Z"));
        doc.put("deleted", false);
        doc.put("scoring", Map.of("status", "DONE", "totalScore", 60.0));
        doc.put("stages", Map.of(
                "DOCUMENT", Map.of("result", document, "resultFixed", false, "mailStatus", "NOT_SENT"),
                "INTERVIEW", Map.of("result", interview, "resultFixed", false, "mailStatus", "NOT_SENT")));
        doc.put("member", null);
        FirestoreFutures.await(firestore.collection("applications").document(aid).set(doc));
    }

    private void update(String aid, Map<String, Object> fields) {
        FirestoreFutures.await(firestore.collection("applications").document(aid).update(fields));
    }

    private DocumentSnapshot app(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid).get());
    }

    private QueryDocumentSnapshot user(String studentId) {
        return FirestoreFutures.await(firestore.collection("users").whereEqualTo("studentId", studentId).get())
                .getDocuments().getFirst();
    }

    private List<QueryDocumentSnapshot> history(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid)
                .collection("history").get()).getDocuments();
    }
}
