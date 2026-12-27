package com.gdgocdgu.homepage.recruit.applicant;

import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.Firestore;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/** 지원자 목록 · 상세를 에뮬레이터의 실제 문서와 실제 로그인 세션으로 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminApplicantControllerTest {

    static final String LIST = "/api/v1/admin/recruitments/rct_5/applications";
    static final String DETAIL = "/api/v1/admin/applications/a_1";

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

    @Test
    void 목록은_학번을_가리고_삭제된_지원서와_다른_회차를_뺀다() throws Exception {
        saveRecruitment();
        save("a_1", Map.of());
        save("a_2", Map.of("deleted", true));
        save("a_3", Map.of("rid", "rct_4"));

        send(LIST)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(content().string("{\"success\":true,\"data\":{\"applications\":[{\"aid\":\"a_1\","
                        + "\"name\":\"홍길동\",\"maskedStudentId\":\"2023****56\",\"major\":\"컴퓨터AI학부\",\"track\":\"BE\","
                        + "\"submittedAt\":\"2027-02-25T14:10:00+09:00\",\"aiScore\":null,\"scoringStatus\":\"PENDING\","
                        + "\"stage\":\"DOCUMENT\",\"result\":\"PENDING\",\"resultFixed\":false,\"interviewAt\":null,"
                        + "\"mailStatus\":\"NOT_SENT\",\"registered\":false}],"
                        + "\"pagination\":{\"page\":1,\"pageSize\":10,\"totalCount\":1,\"totalPages\":1},"
                        + "\"summary\":{\"total\":1,\"pass\":0,\"fail\":0,\"pending\":1},"
                        + "\"lock\":{\"locked\":true,\"lockedAt\":\"2027-03-07T18:00:00+09:00\",\"lockedBy\":\"김운영\"}}}"));
    }

    @Test
    void 지원자가_없으면_빈_목록이고_회차가_없거나_조건이_틀리면_오류다() throws Exception {
        saveRecruitment();

        send(LIST).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.applications").isEmpty())
                .andExpect(jsonPath("$.data.pagination.totalPages").value(0));
        send("/api/v1/admin/recruitments/rct_404/applications").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
        send(LIST + "?stage=FINAL").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        send(LIST + "?sort=cohort").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void 막_제출한_지원서는_제출한_폼의_문항과_빈_채점_결과를_준다() throws Exception {
        saveRecruitment();
        save("a_1", Map.of());

        send(DETAIL)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(content().string("{\"success\":true,\"data\":{\"aid\":\"a_1\",\"rid\":\"rct_5\","
                        + "\"applicant\":{\"name\":\"홍길동\",\"studentId\":\"2023123456\",\"major\":\"컴퓨터AI학부\","
                        + "\"email\":\"hong@dgu.ac.kr\",\"phone\":\"010-0000-0000\"},\"track\":\"BE\","
                        + "\"submittedAt\":\"2027-02-25T14:10:00+09:00\",\"answers\":["
                        + "{\"questionId\":\"q1\",\"title\":\"지원 동기\",\"type\":\"LONG_TEXT\",\"value\":\"배우고 싶어서\"},"
                        + "{\"questionId\":\"q2\",\"title\":\"가능 요일\",\"type\":\"MULTI_CHOICE\",\"value\":null,"
                        + "\"values\":[\"월\",\"수\"]},"
                        + "{\"questionId\":\"q3\",\"title\":\"링크\",\"type\":\"URL\",\"value\":null}],"
                        + "\"scoring\":{\"status\":\"PENDING\",\"criteriaVersion\":2,\"totalScore\":null,\"items\":[],"
                        + "\"model\":null,\"scoredAt\":null,\"error\":null,\"instructionIgnored\":false},"
                        + "\"stages\":{\"DOCUMENT\":{\"result\":\"PENDING\",\"resultFixed\":false,\"mailStatus\":\"NOT_SENT\"},"
                        + "\"INTERVIEW\":{\"result\":\"PENDING\",\"resultFixed\":false,\"mailStatus\":\"NOT_SENT\","
                        + "\"interviewAt\":null,\"durationMin\":null,\"location\":null,\"interviewers\":[]}},"
                        + "\"reviews\":[],\"history\":[],"
                        + "\"locks\":{\"DOCUMENT\":{\"locked\":true,\"lockedAt\":\"2027-03-07T18:00:00+09:00\","
                        + "\"lockedBy\":\"김운영\"},\"INTERVIEW\":{\"locked\":false,\"lockedAt\":null,\"lockedBy\":null}},"
                        + "\"registered\":false}}"));
    }

    @Test
    void 폼을_새로_게시해도_제출한_버전의_문항을_보여준다() throws Exception {
        saveRecruitment();
        DocumentReference recruitment = firestore.collection("recruitments").document("rct_5");
        FirestoreFutures.await(recruitment.update("publishedFormVersion", 4));
        FirestoreFutures.await(recruitment.collection("formVersions").document("4").set(Map.of("version", 4,
                "questions", List.of(question("q1", "LONG_TEXT", "바뀐 제목", List.of())))));
        save("a_1", Map.of());

        send(DETAIL)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.answers.length()").value(3))
                .andExpect(jsonPath("$.data.answers[0].title").value("지원 동기"));
    }

    @Test
    void 저장_구조가_깨진_지원서는_그_건만_목록에서_뺀다() throws Exception {
        saveRecruitment();
        save("a_1", Map.of());
        save("a_2", Map.of("stages", Map.of()));
        save("a_3", Map.of("submittedAt", "2027-02-25"));

        send(LIST)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.applications.length()").value(1))
                .andExpect(jsonPath("$.data.applications[0].aid").value("a_1"))
                .andExpect(jsonPath("$.data.summary.total").value(1));
    }

    @Test
    void 채점과_면접과_검토가_끝난_지원서는_모두_담고_이력은_최신순이다() throws Exception {
        saveRecruitment();
        DocumentReference ref = save("a_1", Map.of(
                "scoring", Map.of("status", "DONE", "criteriaVersion", 2, "totalScore", 66.6, "model", "gemini-flash",
                        "scoredAt", time("2027-02-25T05:12:00Z"), "instructionIgnored", true,
                        "items", List.of(Map.of("itemId", "motivation", "name", "지원 동기", "level", 4, "weight", 33,
                                "score", 26.4, "reason", "근거"))),
                "stages", Map.of(
                        "DOCUMENT", Map.of("result", "PASS", "resultFixed", true, "mailStatus", "SENT"),
                        "INTERVIEW", Map.of("result", "PENDING", "resultFixed", false, "mailStatus", "NOT_SENT",
                                "interview", Map.of("startAt", time("2027-03-10T05:00:00Z"), "durationMin", 30,
                                        "location", "신공학관 3층", "interviewerIds", List.of("usr_001")))),
                "member", Map.of("status", "CREATED")));
        FirestoreFutures.await(ref.collection("reviews").document("usr_001").set(Map.of("reviewerName", "김운영",
                "memo", "좋음", "manualScore", 80, "updatedAt", time("2027-02-26T01:00:00Z"))));
        history(ref, "EMAIL_CHANGED", "2027-02-27T01:00:00Z");
        history(ref, "RESULT_CHANGED", "2027-03-01T11:00:00Z");

        send(DETAIL)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scoring.totalScore").value(66.6))
                .andExpect(jsonPath("$.data.scoring.items[0].level").value(4))
                .andExpect(jsonPath("$.data.scoring.items[0].score").value(26.4))
                .andExpect(jsonPath("$.data.scoring.scoredAt").value("2027-02-25T14:12:00+09:00"))
                .andExpect(jsonPath("$.data.scoring.instructionIgnored").value(true))
                .andExpect(jsonPath("$.data.stages.DOCUMENT.mailStatus").value("SENT"))
                .andExpect(jsonPath("$.data.stages.INTERVIEW.interviewAt").value("2027-03-10T14:00:00+09:00"))
                .andExpect(jsonPath("$.data.stages.INTERVIEW.location").value("신공학관 3층"))
                .andExpect(jsonPath("$.data.stages.INTERVIEW.interviewers[0]").value("usr_001"))
                .andExpect(jsonPath("$.data.reviews[0].reviewerId").value("usr_001"))
                .andExpect(jsonPath("$.data.reviews[0].manualScore").value(80))
                .andExpect(jsonPath("$.data.history[0].action").value("RESULT_CHANGED"))
                .andExpect(jsonPath("$.data.history[1].action").value("EMAIL_CHANGED"))
                .andExpect(jsonPath("$.data.registered").value(true));

        send(LIST + "?stage=INTERVIEW")
                .andExpect(jsonPath("$.data.applications[0].aiScore").value(66.6))
                .andExpect(jsonPath("$.data.applications[0].interviewAt").value("2027-03-10T14:00:00+09:00"))
                .andExpect(jsonPath("$.data.applications[0].registered").value(true))
                .andExpect(jsonPath("$.data.lock.locked").value(false));
    }

    @Test
    void 없거나_삭제된_지원서는_404다() throws Exception {
        saveRecruitment();
        save("a_1", Map.of("deleted", true));

        for (String path : List.of(DETAIL, "/api/v1/admin/applications/a_404")) {
            send(path).andExpect(status().isNotFound()).andExpect(content().string(
                    "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"지원서를 찾을 수 없습니다.\"}"));
        }
    }

    @Test
    void 운영진이_아니면_볼_수_없다() throws Exception {
        String general = AuthTestSessions.generalBearer(firestore);
        for (String path : List.of(LIST, DETAIL)) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, general)).andExpect(status().isForbidden());
        }
    }

    private ResultActions send(String path) throws Exception {
        return mockMvc.perform(MockMvcRequestBuilders.get(path)
                .header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore)));
    }

    private void saveRecruitment() {
        DocumentReference ref = firestore.collection("recruitments").document("rct_5");
        FirestoreFutures.await(ref.set(Map.of("cohort", 5, "stages", Map.of(
                "DOCUMENT", Map.of("confirmed", true, "confirmedAt", time("2027-03-07T09:00:00Z"),
                        "confirmedBy", "usr_001", "confirmedByName", "김운영"),
                "INTERVIEW", Map.of("confirmed", false)))));
        FirestoreFutures.await(ref.collection("formVersions").document("3").set(Map.of("version", 3, "questions", List.of(
                question("q1", "LONG_TEXT", "지원 동기", List.of()),
                question("q2", "MULTI_CHOICE", "가능 요일", List.of()),
                question("q3", "URL", "링크", List.of("BE")),
                question("q4", "SHORT_TEXT", "FE 전용", List.of("FE"))))));
    }

    private static Map<String, Object> question(String id, String type, String title, List<String> trackOnly) {
        return Map.of("questionId", id, "type", type, "title", title, "required", false, "trackOnly", trackOnly);
    }

    /** RCT-005가 만드는 문서와 같은 모양. {@code overrides}로 최상위 필드를 바꾼다. */
    private DocumentReference save(String aid, Map<String, Object> overrides) {
        Map<String, Object> scoring = new HashMap<>();
        scoring.put("status", "PENDING");
        scoring.put("criteriaVersion", 2);
        scoring.put("totalScore", null);
        scoring.put("items", List.of());
        scoring.put("error", null);
        Map<String, Object> interview = new HashMap<>();
        interview.put("result", "PENDING");
        interview.put("resultFixed", false);
        interview.put("mailStatus", "NOT_SENT");
        interview.put("interview", null);

        Map<String, Object> doc = new HashMap<>();
        doc.put("rid", "rct_5");
        doc.put("formVersion", 3);
        doc.put("applicant", Map.of("name", "홍길동", "studentId", "2023123456", "major", "컴퓨터AI학부",
                "email", "hong@dgu.ac.kr", "phone", "010-0000-0000"));
        doc.put("track", "BE");
        doc.put("answers", List.of(Map.of("questionId", "q1", "value", "배우고 싶어서"),
                Map.of("questionId", "q2", "values", List.of("월", "수"))));
        doc.put("submittedAt", time("2027-02-25T05:10:00Z"));
        doc.put("deleted", false);
        doc.put("scoring", scoring);
        doc.put("stages", Map.of("DOCUMENT",
                Map.of("result", "PENDING", "resultFixed", false, "mailStatus", "NOT_SENT"), "INTERVIEW", interview));
        doc.put("member", null);
        doc.putAll(overrides);
        DocumentReference ref = firestore.collection("applications").document(aid);
        FirestoreFutures.await(ref.set(doc));
        return ref;
    }

    private static void history(DocumentReference ref, String action, String at) {
        FirestoreFutures.await(ref.collection("history").add(Map.of("action", action, "before", "PENDING",
                "after", "PASS", "actorName", "김운영", "at", time(at))));
    }

    private static Timestamp time(String value) {
        return Timestamp.parseTimestamp(value);
    }
}
