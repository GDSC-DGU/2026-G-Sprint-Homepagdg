package com.gdgocdgu.homepage.recruit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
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
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** API-RCT-009 · 010 · 011을 에뮬레이터의 실제 트랜잭션과 로그인 세션으로 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminFormControllerTest {

    static final String FORM = "/api/v1/admin/recruitments/rct_5/form";
    static final String PUBLISH = FORM + "/publish";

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
    void 초안을_저장하고_명세_형식으로_조회한다() throws Exception {
        saveRecruitment();

        send(put(FORM), draft("q1")).andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"version\":1,\"status\":\"DRAFT\"}}"));

        assertThat(recruitment().getLong("latestFormVersion")).isEqualTo(1);
        assertThat(recruitment().get("publishedFormVersion")).isNull();
        assertThat(recruitment().getString("updatedBy")).isEqualTo("test-admin");
        send(get(FORM), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.version").value(1))
                .andExpect(jsonPath("$.data.status").value("DRAFT"))
                .andExpect(jsonPath("$.data.publishedVersion").isEmpty())
                .andExpect(jsonPath("$.data.questions[0].questionId").value("q1"))
                .andExpect(jsonPath("$.data.questions[0].maxLength").doesNotExist())
                .andExpect(jsonPath("$.data.questions[0].description").doesNotExist())
                .andExpect(jsonPath("$.data.updatedBy").value("테스트 ADMIN"))
                .andExpect(jsonPath("$.data.updatedAt").value(matchesPattern(".*T\\d{2}:\\d{2}:\\d{2}\\+09:00")));
    }

    @Test
    void 저장할_때마다_새_버전을_만들고_이전_버전은_그대로_둔다() throws Exception {
        saveRecruitment();
        saveCriteria("q1");
        send(put(FORM), draft("q1")).andExpect(jsonPath("$.data.version").value(1));
        send(put(FORM), draft("q2")).andExpect(jsonPath("$.data.version").value(2));
        // 다른 운영진이 v2를 저장했어도 v1을 게시하면 v1의 문항이 그대로 공개된다.
        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isOk());

        send(get(FORM), null)
                .andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.publishedVersion").value(1))
                .andExpect(jsonPath("$.data.questions[0].questionId").value("q2"));
        send(get(FORM).param("version", "1"), null)
                .andExpect(jsonPath("$.data.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.data.questions[0].questionId").value("q1"));
    }

    @Test
    void 최신_버전_값이_비어_있어도_게시본을_덮어쓰지_않는다() throws Exception {
        saveRecruitment();
        saveCriteria("q1");
        send(put(FORM), draft("q1"));
        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isOk());
        FirestoreFutures.await(recruitmentRef().update("latestFormVersion", null));

        send(put(FORM), draft("q2")).andExpect(jsonPath("$.data.version").value(2));

        assertThat(form(1).getString("status")).isEqualTo("PUBLISHED");
    }

    @Test
    void 게시하면_지원자가_그_버전을_보고_회차를_예약할_수_있다() throws Exception {
        saveRecruitment();
        saveCriteria("q1");
        send(put(FORM), draft("q1")).andExpect(status().isOk());

        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"publishedVersion\":1}}"));

        assertThat(form(1).getString("status")).isEqualTo("PUBLISHED");
        assertThat(form(1).getString("publishedBy")).isEqualTo("test-admin");
        send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .patch("/api/v1/admin/recruitments/rct_5"), "{\"status\":\"SCHEDULED\"}").andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/recruitments/rct_5/form")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.formVersion").value(1));
    }

    @Test
    void 이미_게시_중인_버전을_다시_게시하면_처음_게시_시각을_유지한다() throws Exception {
        saveRecruitment();
        saveCriteria("q1");
        send(put(FORM), draft("q1"));
        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isOk());
        Timestamp first = form(1).getTimestamp("publishedAt");

        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.publishedVersion").value(1));

        assertThat(form(1).getTimestamp("publishedAt")).isEqualTo(first);
    }

    @Test
    void 평가_기준이_없거나_폼에_없는_문항을_쓰면_게시하지_않는다() throws Exception {
        saveRecruitment();
        send(put(FORM), draft("q1"));

        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CRITERIA_NOT_READY"));
        saveCriteria("q1", "q9");
        send(post(PUBLISH), "{\"version\":1}").andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"CRITERIA_QUESTION_MISMATCH\","
                        + "\"message\":\"평가 기준이 이 폼에 없는 문항을 참조합니다.\"}"));

        assertThat(recruitment().get("publishedFormVersion")).isNull();
        assertThat(form(1).getString("status")).isEqualTo("DRAFT");
    }

    @Test
    void 없는_폼_버전_회차는_404다() throws Exception {
        saveRecruitment();
        saveCriteria("q1");

        send(get(FORM), null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("지원폼이 없습니다."));
        send(get(FORM).param("version", "7"), null).andExpect(status().isNotFound());
        send(post(PUBLISH), "{\"version\":7}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("지원폼 버전을 찾을 수 없습니다."));
        send(put(FORM.replace("rct_5", "rct_404")), draft("q1")).andExpect(status().isNotFound());
    }

    @Test
    void 잘못된_요청은_400이고_저장하지_않는다() throws Exception {
        saveRecruitment();

        send(put(FORM), draft("q1").replace("\"trackOnly\":[]", "\"trackOnly\":[\"Design\"]"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("문항 설정이 올바르지 않습니다."));
        send(post(PUBLISH), "{}").andExpect(status().isBadRequest());

        assertThat(recruitment().get("latestFormVersion")).isNull();
    }

    @Test
    void 운영진이_아니면_모두_막힌다() throws Exception {
        String general = AuthTestSessions.generalBearer(firestore);
        for (MockHttpServletRequestBuilder request : List.of(get(FORM), put(FORM), post(PUBLISH))) {
            mockMvc.perform(request.contentType(MediaType.APPLICATION_JSON).content("{}")
                    .header(HttpHeaders.AUTHORIZATION, general)).andExpect(status().isForbidden());
        }
        mockMvc.perform(get(FORM)).andExpect(status().isUnauthorized());
    }

    private ResultActions send(MockHttpServletRequestBuilder request, String body) throws Exception {
        request.header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore));
        return mockMvc.perform(body == null ? request : request.contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String draft(String questionId) {
        return "{\"questions\":[{\"questionId\":\"" + questionId + "\",\"type\":\"LONG_TEXT\",\"title\":\"지원 동기\","
                + "\"required\":true,\"trackOnly\":[]}]}";
    }

    private DocumentReference recruitmentRef() {
        return firestore.collection("recruitments").document("rct_5");
    }

    private DocumentSnapshot recruitment() {
        return FirestoreFutures.await(recruitmentRef().get());
    }

    private DocumentSnapshot form(int version) {
        return FirestoreFutures.await(recruitmentRef().collection("formVersions")
                .document(String.valueOf(version)).get());
    }

    private void saveRecruitment() {
        Map<String, Object> doc = new HashMap<>();
        doc.put("cohort", 5);
        doc.put("title", "5기 모집");
        doc.put("status", "DRAFT");
        doc.put("closedManually", false);
        doc.put("applyStartAt", Timestamp.parseTimestamp("2000-01-01T00:00:00Z"));
        doc.put("applyEndAt", Timestamp.parseTimestamp("2999-01-01T00:00:00Z"));
        doc.put("tracks", List.of("BE", "FE"));
        doc.put("noticeMarkdown", "안내");
        doc.put("latestFormVersion", null);
        doc.put("publishedFormVersion", null);
        doc.put("currentCriteriaVersion", null);
        FirestoreFutures.await(recruitmentRef().set(doc));
    }

    private void saveCriteria(String... questionIds) {
        Map<String, Object> item = Map.of("itemId", "i1", "name", "동기", "questionIds", List.of(questionIds),
                "guide", "예시", "weight", 100);
        FirestoreFutures.await(recruitmentRef().collection("criteriaVersions").document("1")
                .set(Map.of("version", 1, "items", List.of(item))));
        FirestoreFutures.await(recruitmentRef().update("currentCriteriaVersion", 1));
    }
}
