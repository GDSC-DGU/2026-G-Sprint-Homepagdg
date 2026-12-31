package com.gdgocdgu.homepage.recruit.applicant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.recruit.ApplicationKeyGenerator;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** 면접 일정 · 이메일 수정 · 삭제를 에뮬레이터의 실제 문서로 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY,
        "RECRUIT_KEY_HMAC_SECRET=MDEyMzQ1Njc4OTAxMjM0NTY3ODkwMTIzNDU2Nzg5MDE="
})
@AutoConfigureMockMvc
class AdminApplicantEditControllerTest {

    static final String BODY = "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"location\":\"신공학관 3층\","
            + "\"interviewers\":[\"usr_1\"]}";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    @Autowired
    ApplicationKeyGenerator keyGenerator;

    @BeforeEach
    void 운영진과_지원서를_준비한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        saveUser("usr_1", "ADMIN", true);
        saveUser("usr_2", "ADMIN", true);
        saveUser("usr_general", "GENERAL", true);
        saveUser("usr_inactive", "ADMIN", false);
        saveApplication("a_1", "hong@dgu.ac.kr", "2020111111", "PASS");
        saveApplication("a_2", "kim@dgu.ac.kr", "2020222222", "PASS");
    }

    // ── 021 ──

    @Test
    void 면접_일정을_저장하고_길이를_생략하면_30분이다() throws Exception {
        interview("a_1", BODY)
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"aid\":\"a_1\","
                        + "\"interviewAt\":\"2027-03-10T14:00:00+09:00\",\"noticeRequired\":false}}"));

        DocumentSnapshot saved = app("a_1");
        assertThat(saved.getTimestamp("stages.INTERVIEW.interview.endAt"))
                .isEqualTo(Timestamp.parseTimestamp("2027-03-10T05:30:00Z"));
        assertThat(saved.get("stages.INTERVIEW.interview.interviewerIds")).isEqualTo(List.of("usr_1"));
        assertThat(saved.getString("stages.INTERVIEW.result")).isEqualTo("PENDING");
        assertThat(history("a_1")).singleElement().satisfies(entry -> {
            assertThat(entry.getString("action")).isEqualTo("INTERVIEW_SCHEDULED");
            assertThat(entry.get("before")).isNull();
            assertThat(entry.getString("after")).isEqualTo("2027-03-10 14:00 · 30분 · 신공학관 3층");
        });

        interview("a_1", BODY).andExpect(status().isOk());
        assertThat(history("a_1")).as("같은 일정이면 이력을 남기지 않는다").hasSize(1);
    }

    @Test
    void 서류_합격_메일을_보낸_뒤_시각이나_장소를_바꾸면_따로_알려야_한다() throws Exception {
        update("a_1", Map.of("stages.DOCUMENT.mailStatus", "SENT"));

        interview("a_1", BODY).andExpect(jsonPath("$.data.noticeRequired").value(false));
        interview("a_1", BODY.replace("usr_1", "usr_2")).andExpect(jsonPath("$.data.noticeRequired").value(false));
        interview("a_1", BODY.replace("3층", "4층")).andExpect(jsonPath("$.data.noticeRequired").value(true));
        interview("a_1", BODY.replace("T14:00", "T15:00")).andExpect(jsonPath("$.data.noticeRequired").value(true));
        assertThat(history("a_1")).extracting(e -> e.getString("after")).contains("면접관 변경").hasSize(4);
    }

    @Test
    void 같은_면접관의_시간이_겹치면_409이고_이어지는_시간은_된다() throws Exception {
        interview("a_1", BODY).andExpect(status().isOk());

        interview("a_2", BODY.replace("T14:00", "T14:20").replace("[\"usr_1\"]", "[\"usr_2\",\"usr_1\"]"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SLOT_CONFLICT"));
        assertThat(app("a_2").get("stages.INTERVIEW.interview")).isNull();

        interview("a_2", BODY.replace("usr_1", "usr_2")).andExpect(status().isOk());
        interview("a_2", BODY.replace("T14:00", "T14:30")).andExpect(status().isOk());
        interview("a_1", BODY.replace("T14:00", "T13:50")).andExpect(status().isOk());
    }

    @Test
    void 삭제된_지원서와_다른_회차의_면접은_겹침으로_보지_않는다() throws Exception {
        interview("a_1", BODY).andExpect(status().isOk());
        update("a_1", Map.of("deleted", true));
        interview("a_2", BODY).andExpect(status().isOk());

        update("a_2", Map.of("rid", "rct_4"));
        saveApplication("a_3", "lee@dgu.ac.kr", "2020333333", "PASS");
        interview("a_3", BODY).andExpect(status().isOk());
    }

    @Test
    void 같은_면접관의_같은_시간을_동시에_저장하면_하나만_된다() throws Exception {
        String bearer = AuthTestSessions.adminBearer(firestore);
        List<Integer> statuses = Stream.of("a_1", "a_2")
                .map(aid -> CompletableFuture.supplyAsync(() -> {
                    try {
                        return mockMvc.perform(put("/api/v1/admin/applications/" + aid + "/interview")
                                        .contentType(MediaType.APPLICATION_JSON).content(BODY)
                                        .header(HttpHeaders.AUTHORIZATION, bearer))
                                .andReturn().getResponse().getStatus();
                    } catch (Exception e) {
                        throw new IllegalStateException(e);
                    }
                })).toList().stream().map(CompletableFuture::join).toList();

        assertThat(statuses).containsExactlyInAnyOrder(200, 409);
    }

    @Test
    void 서류_합격자가_아니거나_면접_결과가_고정되면_409다() throws Exception {
        update("a_1", Map.of("stages.DOCUMENT.result", "PENDING"));
        update("a_2", Map.of("stages.INTERVIEW.resultFixed", true));

        interview("a_1", BODY).andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"NOT_ELIGIBLE\","
                        + "\"message\":\"서류 합격자만 면접 일정을 지정할 수 있습니다.\"}"));
        interview("a_2", BODY).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RESULT_FIXED"));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{}",
            "{\"startAt\":\"2027-03-10T14:05:00+09:00\",\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"2027-03-10T14:00:01+09:00\",\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00\",\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"+99999-03-10T14:00:00+09:00\",\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"interviewers\":[]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"interviewers\":[\"usr_1\",\"usr_general\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"interviewers\":[\"usr_inactive\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"interviewers\":[\"usr_none\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"interviewers\":[\"usr_1/authSessions/x\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"durationMin\":0,\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"durationMin\":25,\"interviewers\":[\"usr_1\"]}",
            "{\"startAt\":\"2027-03-10T14:00:00+09:00\",\"durationMin\":190,\"interviewers\":[\"usr_1\"]}"
    })
    void 면접_일정_값이_틀리면_400이다(String body) throws Exception {
        interview("a_1", body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(app("a_1").get("stages.INTERVIEW.interview")).isNull();
    }

    // ── 032 ──

    @Test
    void 이메일과_중복_키를_함께_바꾸고_이력에는_가린_값만_남긴다() throws Exception {
        email("a_1", " New.Hong@DGU.ac.kr ")
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(jsonPath("$.data.email").value("new.hong@dgu.ac.kr"))
                .andExpect(jsonPath("$.data.updatedAt").isString());

        assertThat(app("a_1").getString("applicant.email")).isEqualTo("new.hong@dgu.ac.kr");
        assertThat(app("a_1").getString("applicant.name")).isEqualTo("홍길동");
        assertThat(emailKey("hong@dgu.ac.kr").exists()).isFalse();
        assertThat(emailKey("new.hong@dgu.ac.kr").getString("aid")).isEqualTo("a_1");
        assertThat(history("a_1")).singleElement().satisfies(entry -> {
            assertThat(entry.getString("action")).isEqualTo("EMAIL_CHANGED");
            assertThat(entry.getString("before")).isEqualTo("ho***@dgu.ac.kr");
            assertThat(entry.getString("after")).isEqualTo("ne***@dgu.ac.kr");
            assertThat(entry.getData().toString()).doesNotContain("hong@");
        });

        email("a_1", "new.hong@dgu.ac.kr").andExpect(status().isOk());
        assertThat(history("a_1")).hasSize(1);
    }

    @Test
    void 다른_지원서가_쓰는_이메일이면_409이고_아무것도_바뀌지_않는다() throws Exception {
        email("a_1", "kim@dgu.ac.kr").andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"APPLICATION_DUPLICATED\","
                        + "\"message\":\"이미 다른 지원서에 등록된 이메일입니다.\"}"));
        assertThat(app("a_1").getString("applicant.email")).isEqualTo("hong@dgu.ac.kr");
        assertThat(emailKey("hong@dgu.ac.kr").exists()).isTrue();

        for (String body : List.of("{}", "{\"email\":\"hong\"}")) {
            send(patch("/api/v1/admin/applications/a_1/applicant-email"), body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("이메일 형식이 올바르지 않습니다."));
        }
    }

    @ParameterizedTest
    @CsvSource({"hong@dgu.ac.kr,ho***@dgu.ac.kr", "ab@dgu.ac.kr,***@dgu.ac.kr", "broken,***"})
    void 짧은_이메일은_모두_가린다(String email, String masked) {
        assertThat(FirestoreApplicantEditRepository.maskEmail(email)).isEqualTo(masked);
    }

    // ── 033 ──

    @Test
    void 삭제하면_목록에서_빠지고_키가_풀리며_사유가_이력에_남는다() throws Exception {
        remove("a_1", "{\"reason\":\" 중복 제출 정리 \"}")
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":null}"));

        DocumentSnapshot deleted = app("a_1");
        assertThat(deleted.getBoolean("deleted")).isTrue();
        assertThat(deleted.getString("deletedBy")).isEqualTo("test-admin");
        assertThat(deleted.getString("deleteReason")).isEqualTo("중복 제출 정리");
        assertThat(deleted.getTimestamp("deletedAt")).isNotNull();
        assertThat(emailKey("hong@dgu.ac.kr").exists()).isFalse();
        assertThat(key(keyGenerator.studentIdKey("2020111111")).exists()).isFalse();
        assertThat(emailKey("kim@dgu.ac.kr").exists()).isTrue();
        assertThat(history("a_1")).singleElement()
                .satisfies(entry -> assertThat(entry.getString("reason")).isEqualTo("중복 제출 정리"));

        send(get("/api/v1/admin/recruitments/rct_5/applications"), null)
                .andExpect(jsonPath("$.data.summary.total").value(1));
        remove("a_1", "{\"reason\":\"다시\"}").andExpect(status().isNotFound());
        interview("a_1", BODY).andExpect(status().isNotFound());
        email("a_1", "x@dgu.ac.kr").andExpect(status().isNotFound());
    }

    @Test
    void 다른_지원서가_가진_키는_지우지_않는다() throws Exception {
        saveKey(keyGenerator.emailKey("hong@dgu.ac.kr"), "a_9");

        remove("a_1", "{\"reason\":\"정리\"}").andExpect(status().isOk());
        assertThat(emailKey("hong@dgu.ac.kr").getString("aid")).isEqualTo("a_9");
    }

    @ParameterizedTest
    @ValueSource(strings = {"CREATED", "ALREADY_MEMBER", "INVITATION_FAILED"})
    void 회원으로_등록한_지원자는_삭제할_수_없다(String memberStatus) throws Exception {
        update("a_1", Map.of("member", Map.of("status", memberStatus)));

        remove("a_1", "{\"reason\":\"정리\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_REGISTERED"));
        assertThat(app("a_1").getBoolean("deleted")).isFalse();
    }

    @Test
    void 삭제_사유가_없으면_400이고_운영진이_아니면_403이다() throws Exception {
        for (String body : List.of("{}", "{\"reason\":\" \"}", "{\"reason\":\"" + "가".repeat(501) + "\"}")) {
            remove("a_1", body).andExpect(status().isBadRequest());
        }
        String general = AuthTestSessions.generalBearer(firestore);
        for (MockHttpServletRequestBuilder request : List.of(put("/api/v1/admin/applications/a_1/interview"),
                patch("/api/v1/admin/applications/a_1/applicant-email"), delete("/api/v1/admin/applications/a_1"))) {
            mockMvc.perform(request.contentType(MediaType.APPLICATION_JSON).content("{}")
                    .header(HttpHeaders.AUTHORIZATION, general)).andExpect(status().isForbidden());
        }
        assertThat(app("a_1").getBoolean("deleted")).isFalse();
    }

    private ResultActions interview(String aid, String body) throws Exception {
        return send(put("/api/v1/admin/applications/" + aid + "/interview"), body);
    }

    private ResultActions email(String aid, String email) throws Exception {
        return send(patch("/api/v1/admin/applications/" + aid + "/applicant-email"), "{\"email\":\"" + email + "\"}");
    }

    private ResultActions remove(String aid, String body) throws Exception {
        return send(delete("/api/v1/admin/applications/" + aid), body);
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String body) throws Exception {
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        return mockMvc.perform(request.header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)));
    }

    private void saveUser(String userId, String role, boolean active) {
        FirestoreFutures.await(firestore.collection("users").document(userId)
                .set(Map.of("name", userId, "role", role, "isActive", active)));
    }

    private void saveApplication(String aid, String email, String studentId, String documentResult) {
        Map<String, Object> interview = new HashMap<>(
                Map.of("result", "PENDING", "resultFixed", false, "mailStatus", "NOT_SENT"));
        interview.put("interview", null);
        Map<String, Object> doc = new HashMap<>();
        doc.put("rid", "rct_5");
        doc.put("formVersion", 1);
        doc.put("applicant", Map.of("name", "홍길동", "email", email, "studentId", studentId));
        doc.put("submittedAt", Timestamp.parseTimestamp("2027-02-25T05:10:00Z"));
        doc.put("deleted", false);
        doc.put("scoring", Map.of("status", "PENDING"));
        doc.put("stages", Map.of(
                "DOCUMENT", Map.of("result", documentResult, "resultFixed", false, "mailStatus", "NOT_SENT"),
                "INTERVIEW", interview));
        FirestoreFutures.await(firestore.collection("applications").document(aid).set(doc));
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").set(Map.of("cohort", 5)));
        saveKey(keyGenerator.emailKey(email), aid);
        saveKey(keyGenerator.studentIdKey(studentId), aid);
    }

    private void saveKey(String keyId, String aid) {
        FirestoreFutures.await(keyRef(keyId).set(Map.of("aid", aid)));
    }

    private void update(String aid, Map<String, Object> fields) {
        FirestoreFutures.await(firestore.collection("applications").document(aid).update(fields));
    }

    private DocumentSnapshot app(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid).get());
    }

    private DocumentSnapshot emailKey(String email) {
        return key(keyGenerator.emailKey(email));
    }

    private DocumentSnapshot key(String keyId) {
        return FirestoreFutures.await(keyRef(keyId).get());
    }

    private DocumentReference keyRef(String keyId) {
        return firestore.collection("recruitments").document("rct_5").collection("applicationKeys").document(keyId);
    }

    private List<QueryDocumentSnapshot> history(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid)
                .collection("history").get()).getDocuments();
    }
}
