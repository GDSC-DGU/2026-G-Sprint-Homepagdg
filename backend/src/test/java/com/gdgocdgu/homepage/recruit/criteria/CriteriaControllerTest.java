package com.gdgocdgu.homepage.recruit.criteria;

import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.gdgocdgu.homepage.support.TestAuth;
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

/** API-RCT-013을 에뮬레이터에 저장한 문서로 확인한다. 에뮬레이터가 꺼져 있으면 건너뛴다. */
@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class CriteriaControllerTest {

    private static final String BODY = """
            {"items":[
              {"itemId":"motivation","name":"지원 동기","questionIds":["q1"],"guide":"5: 좋음","weight":30},
              {"itemId":"experience","name":"개발 경험","questionIds":["q2","q3"],"guide":"5: 좋음","weight":70}]}""";

    @Autowired
    MockMvc mockMvc;
    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;
    private String admin;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        admin = TestAuth.seed(firestore, "ADMIN");
    }

    @Test
    void 저장하면_새_버전과_재채점_대상_수를_명세_형식으로_돌려준다() throws Exception {
        saveRecruitment(2);
        saveApplication("rct_5", false, 1);
        saveApplication("rct_5", false, 2);
        saveApplication("rct_5", false, 3);
        saveApplication("rct_5", true, 1);

        mockMvc.perform(put("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"version\":3,\"needsRescore\":2}}"));

        DocumentSnapshot saved = FirestoreFutures.await(firestore.collection("recruitments").document("rct_5")
                .collection("criteriaVersions").document("3").get());
        assertThat(saved.getString("createdBy")).isEqualTo("test-member");
    }

    @Test
    void 가중치_합이_100이_아니면_400이다() throws Exception {
        saveRecruitment(null);

        mockMvc.perform(put("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY.replace("\"weight\":70", "\"weight\":60")))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(
                        "{\"success\":false,\"code\":\"VALIDATION_FAILED\",\"message\":\"평가 기준을 확인해주세요.\"}"));
    }

    @Test
    void 폼에_없는_문항이면_400이다() throws Exception {
        saveRecruitment(null);

        mockMvc.perform(put("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY.replace("\"q3\"", "\"nope\"")))
                .andExpect(status().isBadRequest())
                .andExpect(content().string(
                        "{\"success\":false,\"code\":\"VALIDATION_FAILED\",\"message\":\"평가 기준을 확인해주세요.\"}"));
    }

    @Test
    void weight가_정수가_아니면_공통_400이다() throws Exception {
        saveRecruitment(null);

        for (String weight : List.of("70.5", "\"70\"", "true", "[70]", "70.0")) {
            mockMvc.perform(put("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(BODY.replace("\"weight\":70", "\"weight\":" + weight)))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().string(
                            "{\"success\":false,\"code\":\"VALIDATION_FAILED\",\"message\":\"요청 형식이 올바르지 않습니다.\"}"));
        }
    }

    @Test
    void 없는_회차는_404_NOT_FOUND다() throws Exception {
        mockMvc.perform(put("/api/v1/admin/recruitments/rct_404/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isNotFound())
                .andExpect(content().string(
                        "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"모집 회차를 찾을 수 없습니다.\"}"));
    }

    private static final String NO_CRITERIA =
            "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"평가 기준이 없습니다.\"}";

    @Test
    void 현재_버전의_기준을_저장된_순서와_필드_그대로_조회한다() throws Exception {
        saveRecruitment(2);
        saveCriteriaVersion(1, "old", 100);
        saveCriteriaVersion(2, "motivation", 30, "experience", 70);

        mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"version\":2,\"items\":["
                        + "{\"itemId\":\"motivation\",\"name\":\"항목 motivation\",\"questionIds\":[\"q1\",\"q2\"],"
                        + "\"guide\":\"5: 좋음\",\"weight\":30},"
                        + "{\"itemId\":\"experience\",\"name\":\"항목 experience\",\"questionIds\":[\"q1\",\"q2\"],"
                        + "\"guide\":\"5: 좋음\",\"weight\":70}]}}"));
    }

    @Test
    void 기준이_없으면_404다() throws Exception {
        saveRecruitment(null);
        mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isNotFound()).andExpect(content().string(NO_CRITERIA));

        saveRecruitment(0);
        mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isNotFound()).andExpect(content().string(NO_CRITERIA));

        // 필드 자체가 없는 문서
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5").set(Map.of("cohort", 5)));
        mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isNotFound()).andExpect(content().string(NO_CRITERIA));
    }

    @Test
    void 없는_회차_조회는_404다() throws Exception {
        mockMvc.perform(get("/api/v1/admin/recruitments/rct_404/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isNotFound())
                .andExpect(content().string(
                        "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"모집 회차를 찾을 수 없습니다.\"}"));
    }

    @Test
    void 현재_버전_문서가_없으면_데이터_오류로_500이다() throws Exception {
        saveRecruitment(3);
        saveCriteriaVersion(1, "old", 100);

        mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isInternalServerError());
    }

    @Test
    void 저장한_직후_조회하면_같은_내용이_돌아온다() throws Exception {
        saveRecruitment(null);

        mockMvc.perform(put("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk());
        String body = mockMvc.perform(get("/api/v1/admin/recruitments/rct_5/criteria")
                        .header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).isEqualTo("{\"success\":true,\"data\":{\"version\":1,\"items\":["
                + "{\"itemId\":\"motivation\",\"name\":\"지원 동기\",\"questionIds\":[\"q1\"],\"guide\":\"5: 좋음\",\"weight\":30},"
                + "{\"itemId\":\"experience\",\"name\":\"개발 경험\",\"questionIds\":[\"q2\",\"q3\"],\"guide\":\"5: 좋음\",\"weight\":70}]}}");
    }

    /** 항목은 (itemId, weight) 쌍으로 넘긴다. 문서에 쓰는 순서가 곧 저장된 순서다. */
    private void saveCriteriaVersion(int version, Object... idAndWeight) {
        List<Map<String, Object>> items = new java.util.ArrayList<>();
        for (int i = 0; i < idAndWeight.length; i += 2) {
            Map<String, Object> item = new java.util.LinkedHashMap<>();
            item.put("itemId", idAndWeight[i]);
            item.put("name", "항목 " + idAndWeight[i]);
            item.put("questionIds", List.of("q1", "q2"));
            item.put("guide", "5: 좋음");
            item.put("weight", idAndWeight[i + 1]);
            items.add(item);
        }
        FirestoreFutures.await(firestore.collection("recruitments").document("rct_5")
                .collection("criteriaVersions").document(String.valueOf(version))
                .set(Map.of("version", version, "items", items)));
    }

    private void saveRecruitment(Integer currentCriteriaVersion) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("cohort", 5);
        doc.put("currentCriteriaVersion", currentCriteriaVersion);
        doc.put("latestFormVersion", 1);
        DocumentReference reference = firestore.collection("recruitments").document("rct_5");
        FirestoreFutures.await(reference.set(doc));
        List<Map<String, Object>> questions = List.of("q1", "q2", "q3").stream()
                .map(id -> Map.<String, Object>of("questionId", id, "type", "LONG_TEXT", "title", "가짜 문항"))
                .toList();
        FirestoreFutures.await(reference.collection("formVersions").document("1")
                .set(Map.of("version", 1, "status", "DRAFT", "questions", questions)));
    }

    private void saveApplication(String rid, boolean deleted, int criteriaVersion) {
        FirestoreFutures.await(firestore.collection("applications").document().set(
                Map.of("rid", rid, "deleted", deleted, "scoring", Map.of("status", "DONE", "criteriaVersion", criteriaVersion))));
    }
}
