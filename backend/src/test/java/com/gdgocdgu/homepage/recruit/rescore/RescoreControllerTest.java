package com.gdgocdgu.homepage.recruit.rescore;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.recruit.scoring.ScoringTaskQueue;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.Timestamp;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** API-RCT-014를 에뮬레이터의 실제 문서로 확인한다. 큐는 mock으로 바꿔 등록 횟수를 본다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class RescoreControllerTest {

    private static final String URL = "/api/v1/admin/applications/a_1/rescore";

    @Autowired
    MockMvc mockMvc;
    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;
    @MockitoBean
    ScoringTaskQueue taskQueue;
    private String admin;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        reset(taskQueue);
        admin = TestAuth.seed(firestore, "ADMIN");
    }

    @Test
    void DONE_지원서를_현재_버전의_PENDING으로_바꾸고_큐에_한_번_등록한다() throws Exception {
        saveRecruitment(3, false);
        saveApplication("DONE", 2, "old-run");

        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isAccepted())
                .andExpect(content().string(
                        "{\"success\":true,\"data\":{\"aid\":\"a_1\",\"scoringStatus\":\"PENDING\",\"criteriaVersion\":3}}"));

        DocumentSnapshot app = app();
        assertThat(app.getString("scoring.status")).isEqualTo("PENDING");
        assertThat(app.getLong("scoring.criteriaVersion")).isEqualTo(3);
        assertThat(app.getString("scoring.runId")).isNull();
        assertThat(app.getLong("scoring.attempts")).isZero();
        assertThat(app.getString("scoring.error")).isNull();
        assertThat(app.getTimestamp("scoring.startedAt")).isNull();
        assertThat(app.getTimestamp("scoring.requestedAt")).isNotNull();
        assertThat(app.getTimestamp("updatedAt")).isEqualTo(app.getTimestamp("scoring.requestedAt"));
        assertResultCleared(app);
        verify(taskQueue).enqueue("a_1", 3);
    }

    @Test
    void FAILED와_scoring이_없는_지원서도_재채점한다() throws Exception {
        saveRecruitment(1, false);
        saveApplication("FAILED", 1, null);
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isAccepted());
        assertThat(app().getString("scoring.status")).isEqualTo("PENDING");

        FirestoreFutures.await(firestore.collection("applications").document("a_1")
                .set(Map.of("rid", "rct_5", "deleted", false)));
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isAccepted());
        assertThat(app().getString("scoring.status")).isEqualTo("PENDING");
        assertThat(app().getLong("scoring.criteriaVersion")).isEqualTo(1);
    }

    @Test
    void 없는_지원서와_삭제된_지원서는_404다() throws Exception {
        String body = "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"지원서를 찾을 수 없습니다.\"}";
        saveRecruitment(1, false);
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isNotFound()).andExpect(content().string(body));

        saveApplication("DONE", 1, null, true);
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isNotFound()).andExpect(content().string(body));
        verify(taskQueue, never()).enqueue(anyString(), anyInt());
    }

    @Test
    void 현재_버전으로_PENDING_또는_RUNNING이면_409_SCORING_IN_PROGRESS다() throws Exception {
        saveRecruitment(2, false);
        for (String status : List.of("PENDING", "RUNNING")) {
            saveApplication(status, 2, "run-x");

            mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin))
                    .andExpect(status().isConflict())
                    .andExpect(content().string(
                            "{\"success\":false,\"code\":\"SCORING_IN_PROGRESS\",\"message\":\"채점이 진행 중입니다.\"}"));
            assertThat(app().getString("scoring.runId")).isEqualTo("run-x");
        }
        verify(taskQueue, never()).enqueue(anyString(), anyInt());
    }

    @Test
    void 이전_버전으로_진행_중이면_재채점을_허용한다() throws Exception {
        saveRecruitment(2, false);
        for (String status : List.of("PENDING", "RUNNING")) {
            reset(taskQueue);
            saveApplication(status, 1, "old-run");

            mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isAccepted());

            DocumentSnapshot app = app();
            assertThat(app.getString("scoring.status")).isEqualTo("PENDING");
            assertThat(app.getLong("scoring.criteriaVersion")).isEqualTo(2);
            assertThat(app.getString("scoring.runId")).isNull();
            assertThat(app.getLong("scoring.attempts")).isZero();
            assertThat(app.getString("scoring.error")).isNull();
            assertResultCleared(app);
            verify(taskQueue).enqueue("a_1", 2);
        }
    }

    @Test
    void 서류_전형이_확정되면_409_STAGE_CONFIRMED다() throws Exception {
        saveRecruitment(2, true);
        saveApplication("DONE", 1, null);

        assertStageConfirmed();
        assertThat(app().getLong("scoring.criteriaVersion")).isEqualTo(1);
        assertThat(app().getString("scoring.status")).isEqualTo("DONE");
    }

    @Test
    void 지원서의_서류_결과가_고정됐거나_면접_단계면_409_STAGE_CONFIRMED다() throws Exception {
        saveRecruitment(2, false);
        saveApplication("DONE", 1, null, false, Map.of("stages", Map.of("DOCUMENT", Map.of("resultFixed", true))));
        assertStageConfirmed();

        saveApplication("DONE", 1, null, false, Map.of("currentStage", "INTERVIEW"));
        assertStageConfirmed();

        // 서류 단계이고 고정되지 않았으면 재채점된다.
        saveApplication("DONE", 1, null, false,
                Map.of("currentStage", "DOCUMENT", "stages", Map.of("DOCUMENT", Map.of("resultFixed", false))));
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isAccepted());
    }

    @Test
    void scoring의_status나_criteriaVersion_타입이_깨져_있으면_진행_중이_아닌_것으로_보고_덮어쓴다() throws Exception {
        saveRecruitment(2, false);
        FirestoreFutures.await(firestore.collection("applications").document("a_1").set(Map.of(
                "rid", "rct_5", "deleted", false, "scoring", Map.of("status", 7, "criteriaVersion", "x"))));

        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isAccepted());

        assertThat(app().getString("scoring.status")).isEqualTo("PENDING");
        assertThat(app().getLong("scoring.criteriaVersion")).isEqualTo(2);
        verify(taskQueue).enqueue("a_1", 2);
    }

    @Test
    void currentCriteriaVersion_deleted_confirmed_타입이_깨져_있으면_500이고_내용을_싣지_않는다() throws Exception {
        // currentCriteriaVersion이 문자열
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5")
                .set(Map.of("currentCriteriaVersion", "비밀값", "stages", Map.of("DOCUMENT", Map.of("confirmed", false)))));
        saveApplication("DONE", 1, null);
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isInternalServerError())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("비밀값"))));

        // stages.DOCUMENT.confirmed가 문자열
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5")
                .set(Map.of("currentCriteriaVersion", 2, "stages", Map.of("DOCUMENT", Map.of("confirmed", "yes")))));
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isInternalServerError());

        // deleted가 문자열
        saveRecruitment(2, false);
        FirestoreFutures.await(firestore.collection("applications").document("a_1")
                .set(Map.of("rid", "rct_5", "deleted", "no")));
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isInternalServerError());

        assertThat(app().getString("deleted")).isEqualTo("no");
        verify(taskQueue, never()).enqueue(anyString(), anyInt());
    }

    @Test
    void 평가_기준이_없으면_409_CRITERIA_NOT_READY다() throws Exception {
        String body = "{\"success\":false,\"code\":\"CRITERIA_NOT_READY\",\"message\":\"평가 기준을 먼저 저장해주세요.\"}";
        saveApplication("DONE", 1, null);
        for (Integer current : new Integer[] {null, 0}) {
            saveRecruitment(current, false);
            mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isConflict()).andExpect(content().string(body));
        }
        verify(taskQueue, never()).enqueue(anyString(), anyInt());
    }

    private void assertStageConfirmed() throws Exception {
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isConflict())
                .andExpect(content().string("{\"success\":false,\"code\":\"STAGE_CONFIRMED\","
                        + "\"message\":\"서류 전형이 확정되어 재채점할 수 없습니다.\"}"));
        verify(taskQueue, never()).enqueue(anyString(), anyInt());
    }

    private static void assertResultCleared(DocumentSnapshot app) {
        assertThat(app.get("scoring.items")).as("items").isEqualTo(List.of());
        for (String field : List.of("totalScore", "model", "promptVersion", "instructionIgnored", "scoredAt")) {
            assertThat(app.get("scoring." + field)).as(field).isNull();
        }
    }

    private DocumentSnapshot app() {
        return FirestoreFutures.await(firestore.collection("applications").document("a_1").get());
    }

    private void saveRecruitment(Integer currentCriteriaVersion, boolean documentConfirmed) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("cohort", 5);
        doc.put("currentCriteriaVersion", currentCriteriaVersion);
        doc.put("stages", Map.of("DOCUMENT", Map.of("confirmed", documentConfirmed),
                "INTERVIEW", Map.of("confirmed", false)));
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").set(doc));
    }

    private void saveApplication(String status, int criteriaVersion, String runId) {
        saveApplication(status, criteriaVersion, runId, false);
    }

    private void saveApplication(String status, int criteriaVersion, String runId, boolean deleted) {
        saveApplication(status, criteriaVersion, runId, deleted, Map.of());
    }

    private void saveApplication(String status, int criteriaVersion, String runId, boolean deleted,
            Map<String, Object> extra) {
        Map<String, Object> scoring = new HashMap<>();
        scoring.put("status", status);
        scoring.put("criteriaVersion", criteriaVersion);
        scoring.put("runId", runId);
        scoring.put("attempts", 2);
        scoring.put("error", "OLD");
        scoring.put("startedAt", Timestamp.now());
        scoring.put("items", List.of(Map.of("itemId", "a", "score", 80.0)));
        scoring.put("totalScore", 80.0);
        scoring.put("model", "m");
        scoring.put("promptVersion", "p1");
        scoring.put("instructionIgnored", false);
        scoring.put("scoredAt", Timestamp.now());
        Map<String, Object> doc = new HashMap<>(extra);
        doc.put("rid", "rct_5");
        doc.put("deleted", deleted);
        doc.put("scoring", scoring);
        FirestoreFutures.await(firestore.collection("applications").document("a_1").set(doc));
    }
}
