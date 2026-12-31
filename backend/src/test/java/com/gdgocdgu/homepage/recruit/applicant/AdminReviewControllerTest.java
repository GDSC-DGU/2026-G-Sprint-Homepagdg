package com.gdgocdgu.homepage.recruit.applicant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.WriteBatch;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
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

/** 검토 메모 · 결과 변경 · 전형 확정을 에뮬레이터의 실제 문서로 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminReviewControllerTest {

    static final String REVIEW = "/api/v1/admin/applications/a_1/review";
    static final String RESULTS = "/api/v1/admin/recruitments/rct_5/results";
    static final String DOCUMENT_LOCK = "/api/v1/admin/recruitments/rct_5/stages/DOCUMENT/lock";
    static final String INTERVIEW_LOCK = "/api/v1/admin/recruitments/rct_5/stages/INTERVIEW/lock";
    static final String LOCK = "{\"locked\":true}";
    static final String UNLOCK = "{\"locked\":false,\"reason\":\" 결과 오류 \"}";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
    }

    // ── 018 ──

    @Test
    void 검토는_작성자별로_하나이고_다시_저장하면_전체를_바꾼다() throws Exception {
        save("a_1", application("PENDING", "PENDING"));
        FirestoreFutures.await(app("a_1").getReference().collection("reviews").document("usr_other")
                .set(Map.of("reviewerName", "다른 운영진", "memo", "남의 메모")));

        send(patch(REVIEW), "{\"memo\":\" 좋음 \",\"manualScore\":80}")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.aid").value("a_1"))
                .andExpect(jsonPath("$.data.updatedAt").isString());
        assertThat(review("test-admin").getString("memo")).isEqualTo("좋음");
        assertThat(review("test-admin").getLong("manualScore")).isEqualTo(80);
        assertThat(review("test-admin").getString("reviewerName")).isEqualTo("테스트 ADMIN");

        send(patch(REVIEW), "{\"memo\":\"수정\",\"manualScore\":null}").andExpect(status().isOk());
        assertThat(review("test-admin").getString("memo")).isEqualTo("수정");
        assertThat(review("test-admin").get("manualScore")).isNull();
        assertThat(review("usr_other").getString("memo")).isEqualTo("남의 메모");
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"manualScore\":101}", "{\"manualScore\":-1}", "{\"manualScore\":80.5}", "{\"manualScore\":\"80\"}"})
    void 점수가_0부터_100_사이의_정수가_아니면_400이다(String body) throws Exception {
        save("a_1", application("PENDING", "PENDING"));

        send(patch(REVIEW), body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(review("test-admin").exists()).isFalse();
    }

    @Test
    void 메모는_1000자까지고_삭제된_지원서에는_쓸_수_없다() throws Exception {
        Map<String, Object> deleted = application("PENDING", "PENDING");
        deleted.put("deleted", true);
        save("a_1", deleted);

        send(patch(REVIEW), "{\"memo\":\"" + "가".repeat(1001) + "\"}").andExpect(status().isBadRequest());
        send(patch(REVIEW), "{\"memo\":\"" + "가".repeat(1000) + "\"}").andExpect(status().isNotFound());
        assertThat(review("test-admin").exists()).isFalse();
    }

    // ── 019 ──

    @Test
    void 결과를_바꾸고_이력을_남기며_바꿀_수_없는_건만_제외한다() throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PENDING", "PENDING"));
        Map<String, Object> fixed = application("PASS", "PENDING");
        stage(fixed, "DOCUMENT").put("resultFixed", true);
        save("a_2", fixed);
        Map<String, Object> other = application("PENDING", "PENDING");
        other.put("rid", "rct_4");
        save("a_3", other);
        save("a_4", application("FAIL", "PENDING"));

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "PASS", "a_2", "FAIL", "a_3", "PASS", "a_4", "FAIL")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updated.length()").value(2))
                .andExpect(jsonPath("$.data.skipped.length()").value(2))
                .andExpect(jsonPath("$.data.skipped[?(@.aid=='a_2')].reason").value("RESULT_FIXED"))
                .andExpect(jsonPath("$.data.skipped[?(@.aid=='a_3')].reason").value("NOT_FOUND"))
                .andExpect(jsonPath("$.data.summary.total").value(3))
                .andExpect(jsonPath("$.data.summary.pass").value(2))
                .andExpect(jsonPath("$.data.summary.fail").value(1));

        assertThat(app("a_1").getString("stages.DOCUMENT.result")).isEqualTo("PASS");
        assertThat(app("a_2").getString("stages.DOCUMENT.result")).isEqualTo("PASS");
        assertThat(app("a_3").getString("stages.DOCUMENT.result")).isEqualTo("PENDING");
        assertThat(history("a_1")).singleElement().satisfies(entry -> {
            assertThat(entry.getString("action")).isEqualTo("RESULT_CHANGED");
            assertThat(entry.getString("stage")).isEqualTo("DOCUMENT");
            assertThat(entry.getString("before")).isEqualTo("PENDING");
            assertThat(entry.getString("after")).isEqualTo("PASS");
            assertThat(entry.getString("actorUserId")).isEqualTo("test-admin");
        });
        assertThat(history("a_2")).isEmpty();
        assertThat(history("a_4")).as("같은 결과면 이력을 남기지 않는다").isEmpty();
    }

    @Test
    void 면접_결과는_서류_합격자만_바꾸고_서류_합격을_거두면_면접도_비운다() throws Exception {
        saveRecruitment(false, false);
        Map<String, Object> passed = application("PASS", "PENDING");
        stage(passed, "INTERVIEW").put("interview", Map.of("location", "신공학관", "durationMin", 30,
                "startAt", Timestamp.parseTimestamp("2027-03-02T05:00:00Z")));
        save("a_1", passed);
        save("a_2", application("FAIL", "PENDING"));

        send(patch(RESULTS), changes("INTERVIEW", Map.of("a_1", "PASS", "a_2", "PASS")))
                .andExpect(jsonPath("$.data.updated[0]").value("a_1"))
                .andExpect(jsonPath("$.data.skipped[0].reason").value("NOT_ELIGIBLE"))
                .andExpect(jsonPath("$.data.summary.total").value(1));

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "FAIL"))).andExpect(status().isOk());
        assertThat(app("a_1").getString("stages.INTERVIEW.result")).isEqualTo("PENDING");
        assertThat(app("a_1").get("stages.INTERVIEW.interview")).isNull();
        assertThat(history("a_1")).extracting(e -> e.getString("action"), e -> e.getString("stage"),
                        e -> e.getString("before"), e -> e.getString("after"), e -> e.getString("reason"))
                .containsExactlyInAnyOrder(
                        tuple("RESULT_CHANGED", "INTERVIEW", "PENDING", "PASS", null),
                        tuple("RESULT_CHANGED", "DOCUMENT", "PASS", "FAIL", null),
                        tuple("RESULT_CHANGED", "INTERVIEW", "PASS", "PENDING", "서류 합격 취소"),
                        tuple("INTERVIEW_SCHEDULED", "INTERVIEW", "2027-03-02 14:00 · 30분 · 신공학관", "삭제", "서류 합격 취소"));
    }

    @Test
    void 지울_면접_정보가_없으면_서류_변경_이력만_남긴다() throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PASS", "PENDING"));

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "FAIL"))).andExpect(status().isOk());
        assertThat(history("a_1")).hasSize(1);
    }

    @Test
    void 면접_결과_메일을_받은_지원자는_서류_결과도_바꾸지_않는다() throws Exception {
        saveRecruitment(false, false);
        Map<String, Object> app = application("PASS", "PASS");
        stage(app, "INTERVIEW").put("resultFixed", true);
        save("a_1", app);

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "FAIL")))
                .andExpect(jsonPath("$.data.skipped[0].reason").value("RESULT_FIXED"));
        assertThat(app("a_1").getString("stages.INTERVIEW.result")).isEqualTo("PASS");
    }

    @Test
    void 확정된_전형은_409이고_없는_회차는_404다() throws Exception {
        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "PASS"))).andExpect(status().isNotFound());
        saveRecruitment(true, false);
        save("a_1", application("PENDING", "PENDING"));

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1", "PASS")))
                .andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"STAGE_CONFIRMED\","
                        + "\"message\":\"확정된 전형은 결과를 바꿀 수 없습니다. 확정을 해제해주세요.\"}"));
        assertThat(app("a_1").getString("stages.DOCUMENT.result")).isEqualTo("PENDING");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"stage\":\"DOCUMENT\"}",
            "{\"stage\":\"DOCUMENT\",\"changes\":[]}",
            "{\"stage\":\"FINAL\",\"changes\":[{\"aid\":\"a_1\",\"result\":\"PASS\"}]}",
            "{\"stage\":\"DOCUMENT\",\"changes\":[{\"aid\":\"a_1\",\"result\":\"pass\"}]}",
            "{\"stage\":\"DOCUMENT\",\"changes\":[null]}",
            "{\"stage\":\"DOCUMENT\",\"changes\":[{\"aid\":\"a_1\",\"result\":\"PASS\"},{\"aid\":\"a_1\",\"result\":\"FAIL\"}]}"
    })
    void 결과_변경_요청이_틀리면_400이다(String body) throws Exception {
        saveRecruitment(false, false);

        send(patch(RESULTS), body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void 지원서_ID_모양이_아니면_NOT_FOUND로_제외한다() throws Exception {
        saveRecruitment(false, false);

        send(patch(RESULTS), changes("DOCUMENT", Map.of("a_1/reviews/x", "PASS")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.skipped[0].reason").value("NOT_FOUND"));
    }

    @Test
    void 한_번에_500건을_바꾸고_501건은_거절한다() throws Exception {
        saveRecruitment(false, false);
        WriteBatch batch = firestore.batch();
        IntStream.rangeClosed(1, 500).forEach(i ->
                batch.set(firestore.collection("applications").document("a_" + i), application("PENDING", "PENDING")));
        FirestoreFutures.await(batch.commit());

        send(patch(RESULTS), changes("DOCUMENT", numbered(501))).andExpect(status().isBadRequest());
        send(patch(RESULTS), changes("DOCUMENT", numbered(500)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.updated.length()").value(500))
                .andExpect(jsonPath("$.data.summary.pass").value(500));
    }

    // ── 020 ──

    @Test
    void 확정하면_합격자를_면접_단계로_옮기고_다시_요청해도_이력이_늘지_않는다() throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PASS", "PENDING"));
        save("a_2", application("FAIL", "PENDING"));

        for (int i = 0; i < 2; i++) {
            send(put(DOCUMENT_LOCK), LOCK)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.stage").value("DOCUMENT"))
                    .andExpect(jsonPath("$.data.locked").value(true))
                    .andExpect(jsonPath("$.data.lockedAt").isString())
                    .andExpect(jsonPath("$.data.lockedBy").value("테스트 ADMIN"));
        }

        assertThat(recruitment().getBoolean("stages.DOCUMENT.confirmed")).isTrue();
        assertThat(recruitment().getString("stages.DOCUMENT.confirmedBy")).isEqualTo("test-admin");
        assertThat(recruitment().getBoolean("stages.INTERVIEW.confirmed")).isFalse();
        assertThat(app("a_1").getString("currentStage")).isEqualTo("INTERVIEW");
        assertThat(app("a_2").getString("currentStage")).isEqualTo("DOCUMENT");
        assertThat(history("a_1")).extracting(e -> e.getString("action")).containsExactly("STAGE_CONFIRMED");
        assertThat(history("a_2")).hasSize(1);
    }

    @Test
    void 미정인_지원자가_있거나_서류보다_먼저면_확정할_수_없다() throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PENDING", "PENDING"));

        send(put(DOCUMENT_LOCK), LOCK)
                .andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"RESULTS_INCOMPLETE\","
                        + "\"message\":\"결과가 정해지지 않은 지원자가 있습니다.\"}"));
        send(put(INTERVIEW_LOCK), LOCK)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("RESULTS_INCOMPLETE"));
        assertThat(recruitment().getBoolean("stages.DOCUMENT.confirmed")).isFalse();
    }

    @ParameterizedTest
    @CsvSource({"2000-01-01T00:00:00Z, 2999-01-01T00:00:00Z", "2998-01-01T00:00:00Z, 2999-01-01T00:00:00Z"})
    void 모집이_끝나기_전에는_서류를_확정할_수_없고_수동_마감하면_확정할_수_있다(String start, String end) throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PASS", "PENDING"));
        var recruitment = firestore.collection("recruitments").document("rct_5");
        FirestoreFutures.await(recruitment.update("applyStartAt", Timestamp.parseTimestamp(start),
                "applyEndAt", Timestamp.parseTimestamp(end)));

        send(put(DOCUMENT_LOCK), LOCK)
                .andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"RECRUITMENT_NOT_CLOSED\","
                        + "\"message\":\"모집이 끝난 뒤에 서류 결과를 확정할 수 있습니다.\"}"));
        assertThat(recruitment().getBoolean("stages.DOCUMENT.confirmed")).isFalse();

        FirestoreFutures.await(recruitment.update("closedManually", true));
        send(put(DOCUMENT_LOCK), LOCK).andExpect(status().isOk());
    }

    @Test
    void 저장_구조가_깨진_지원서가_있으면_확정하지_않는다() throws Exception {
        saveRecruitment(false, false);
        save("a_1", application("PASS", "PENDING"));
        Map<String, Object> broken = application("PASS", "PENDING");
        broken.put("stages", Map.of());
        save("a_2", broken);

        send(put(DOCUMENT_LOCK), LOCK).andExpect(status().isInternalServerError());
        assertThat(recruitment().getBoolean("stages.DOCUMENT.confirmed")).isFalse();
    }

    @Test
    void 해제하면_사유가_이력에_남고_메일을_받은_합격자는_면접_단계에_남는다() throws Exception {
        saveRecruitment(true, false);
        Map<String, Object> passed = application("PASS", "PENDING");
        passed.put("currentStage", "INTERVIEW");
        save("a_1", passed);
        Map<String, Object> mailed = application("PASS", "PENDING");
        mailed.put("currentStage", "INTERVIEW");
        stage(mailed, "DOCUMENT").put("resultFixed", true);
        save("a_2", mailed);

        send(put(DOCUMENT_LOCK), UNLOCK)
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"stage\":\"DOCUMENT\",\"locked\":false,"
                        + "\"lockedAt\":null,\"lockedBy\":null}}"));

        assertThat(recruitment().getBoolean("stages.DOCUMENT.confirmed")).isFalse();
        assertThat(recruitment().get("stages.DOCUMENT.confirmedByName")).isNull();
        assertThat(recruitment().getString("stages.DOCUMENT.unlockedReason")).isEqualTo("결과 오류");
        assertThat(app("a_1").getString("currentStage")).isEqualTo("DOCUMENT");
        assertThat(app("a_2").getString("currentStage")).isEqualTo("INTERVIEW");

        mockMvc.perform(get("/api/v1/admin/applications/a_1")
                        .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)))
                .andExpect(jsonPath("$.data.history[0].action").value("STAGE_UNLOCKED"))
                .andExpect(jsonPath("$.data.history[0].after").value("결과 오류"));
    }

    @Test
    void 해제_사유가_없으면_400이고_면접이_확정돼_있으면_서류를_해제할_수_없다() throws Exception {
        saveRecruitment(true, true);

        for (String body : List.of("{\"locked\":false}", "{\"locked\":false,\"reason\":\" \"}")) {
            send(put(DOCUMENT_LOCK), body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("해제 사유를 입력해주세요."));
        }
        send(put(DOCUMENT_LOCK), "{}").andExpect(status().isBadRequest());
        send(put(DOCUMENT_LOCK), UNLOCK).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("STAGE_CONFIRMED"));
        send(put(INTERVIEW_LOCK), UNLOCK).andExpect(status().isOk());
        send(put(DOCUMENT_LOCK), UNLOCK).andExpect(status().isOk());
        send(put(DOCUMENT_LOCK), UNLOCK).andExpect(status().isOk());
    }

    @Test
    void 운영진이_아니면_쓸_수_없다() throws Exception {
        String general = AuthTestSessions.generalBearer(firestore);
        for (MockHttpServletRequestBuilder request : List.of(patch(REVIEW), patch(RESULTS), put(DOCUMENT_LOCK))) {
            mockMvc.perform(request.contentType(MediaType.APPLICATION_JSON).content("{}")
                    .header(HttpHeaders.AUTHORIZATION, general)).andExpect(status().isForbidden());
        }
        mockMvc.perform(patch(RESULTS).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String body) throws Exception {
        return mockMvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(body)
                .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)));
    }

    private static String changes(String stage, Map<String, String> results) {
        return "{\"stage\":\"" + stage + "\",\"changes\":[" + results.entrySet().stream()
                .map(e -> "{\"aid\":\"" + e.getKey() + "\",\"result\":\"" + e.getValue() + "\"}")
                .collect(Collectors.joining(",")) + "]}";
    }

    private static Map<String, String> numbered(int count) {
        return IntStream.rangeClosed(1, count).boxed().collect(Collectors.toMap(i -> "a_" + i, i -> "PASS"));
    }

    private void saveRecruitment(boolean documentConfirmed, boolean interviewConfirmed) {
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").set(Map.of("cohort", 5,
                "status", "OPEN", "publishedFormVersion", 1,
                "applyStartAt", Timestamp.parseTimestamp("2000-01-01T00:00:00Z"),
                "applyEndAt", Timestamp.parseTimestamp("2000-02-01T00:00:00Z"),
                "stages", Map.of("DOCUMENT", Map.of("confirmed", documentConfirmed),
                        "INTERVIEW", Map.of("confirmed", interviewConfirmed)))));
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5")
                .collection("formVersions").document("1").set(Map.of("version", 1, "questions", List.of())));
    }

    private static Map<String, Object> application(String document, String interview) {
        Map<String, Object> stages = new HashMap<>();
        stages.put("DOCUMENT", stageState(document));
        stages.put("INTERVIEW", stageState(interview));
        Map<String, Object> doc = new HashMap<>();
        doc.put("rid", "rct_5");
        doc.put("formVersion", 1);
        doc.put("applicant", Map.of("name", "홍길동"));
        doc.put("submittedAt", Timestamp.parseTimestamp("2027-02-25T05:10:00Z"));
        doc.put("deleted", false);
        doc.put("currentStage", "DOCUMENT");
        doc.put("scoring", Map.of("status", "DONE", "totalScore", 60.0));
        doc.put("stages", stages);
        return doc;
    }

    private static Map<String, Object> stageState(String result) {
        return new HashMap<>(Map.of("result", result, "resultFixed", false, "mailStatus", "NOT_SENT"));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> stage(Map<String, Object> application, String stage) {
        return (Map<String, Object>) ((Map<String, Object>) application.get("stages")).get(stage);
    }

    private void save(String aid, Map<String, Object> doc) {
        FirestoreFutures.await(firestore.collection("applications").document(aid).set(doc));
    }

    private DocumentSnapshot app(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid).get());
    }

    private DocumentSnapshot recruitment() {
        return FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").get());
    }

    private DocumentSnapshot review(String userId) {
        return FirestoreFutures.await(firestore.collection("applications").document("a_1")
                .collection("reviews").document(userId).get());
    }

    private List<QueryDocumentSnapshot> history(String aid) {
        return FirestoreFutures.await(firestore.collection("applications").document(aid)
                .collection("history").get()).getDocuments();
    }
}
