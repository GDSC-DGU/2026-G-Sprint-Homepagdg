package com.gdgocdgu.homepage.project;

import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * API-PRJ-003 · 004를 에뮬레이터의 실제 문서와 실제 로그인 세션으로 확인한다. 데이터는 모두 가짜 값.
 * 에뮬레이터가 꺼져 있으면 건너뛴다. CI는 에뮬레이터를 띄운 채 실행한다.
 */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminProjectControllerTest {

    static final String LIST = "/api/v1/admin/projects";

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
    void 운영진은_삭제되지_않은_공개_비공개_프로젝트를_최신순으로_받는다() throws Exception {
        save("prj_public", projectDoc("동국 식단 알리미", true, false, "2026-11-01T12:00:00Z"));
        save("prj_private", projectDoc("비공개 식단 실험", false, false, "2026-11-02T12:00:00Z"));
        save("prj_deleted", projectDoc("삭제된 프로젝트", true, true, "2026-11-03T12:00:00Z"));

        mockMvc.perform(asAdmin(get(LIST)))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"content\":["
                        + "{\"projectId\":\"prj_private\",\"thumbnailUrl\":null,\"title\":\"비공개 식단 실험\","
                        + "\"summary\":\"요약\",\"cohort\":\"4\",\"isPublic\":false,\"createdAt\":\"2026-11-02T21:00:00+09:00\","
                        + "\"updatedAt\":\"2026-11-03T10:20:00+09:00\",\"updatedBy\":\"usr_admin02\"},"
                        + "{\"projectId\":\"prj_public\",\"thumbnailUrl\":null,\"title\":\"동국 식단 알리미\","
                        + "\"summary\":\"요약\",\"cohort\":\"4\",\"isPublic\":true,\"createdAt\":\"2026-11-01T21:00:00+09:00\","
                        + "\"updatedAt\":\"2026-11-03T10:20:00+09:00\",\"updatedBy\":\"usr_admin02\"}],"
                        + "\"page\":0,\"size\":20,\"totalElements\":2,\"totalPages\":1}}"));
    }

    @Test
    void visibility_PUBLIC이면_공개_프로젝트만_받는다() throws Exception {
        save("prj_public", projectDoc("공개", true, false, "2026-11-01T12:00:00Z"));
        save("prj_private", projectDoc("비공개", false, false, "2026-11-02T12:00:00Z"));

        mockMvc.perform(asAdmin(get(LIST).param("visibility", "PUBLIC")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].projectId").value("prj_public"));
    }

    @Test
    void 정해지지_않은_visibility는_400_VALIDATION_FAILED다() throws Exception {
        mockMvc.perform(asAdmin(get(LIST).param("visibility", "HIDDEN")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    }

    @Test
    void size가_100을_넘으면_400_INVALID_PAGE_REQUEST다() throws Exception {
        mockMvc.perform(asAdmin(get(LIST).param("size", "101")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAGE_REQUEST"));
    }

    @Test
    void 운영진은_비공개_프로젝트_단건을_전체_필드로_받는다() throws Exception {
        save("prj_private", projectDoc("비공개 식단 실험", false, false, "2026-11-01T12:00:00Z"));

        mockMvc.perform(asAdmin(get(LIST + "/prj_private")))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{"
                        + "\"projectId\":\"prj_private\",\"title\":\"비공개 식단 실험\",\"summary\":\"요약\","
                        + "\"description\":\"상세 설명\",\"cohort\":\"4\",\"thumbnail\":null,\"images\":[],"
                        + "\"members\":[\"테스트 회원1\"],"
                        + "\"links\":[{\"label\":\"GitHub\",\"url\":\"https://github.com/example/repo\"}],"
                        + "\"isPublic\":false,\"createdAt\":\"2026-11-01T21:00:00+09:00\",\"createdBy\":\"usr_admin01\","
                        + "\"updatedAt\":\"2026-11-03T10:20:00+09:00\",\"updatedBy\":\"usr_admin02\"}}"));
    }

    @Test
    void 삭제되었거나_없는_프로젝트_단건은_404다() throws Exception {
        save("prj_deleted", projectDoc("삭제", true, true, "2026-11-01T12:00:00Z"));

        for (String id : List.of("prj_deleted", "prj_missing")) {
            mockMvc.perform(asAdmin(get(LIST + "/" + id)))
                    .andExpect(status().isNotFound())
                    .andExpect(content().string(
                            "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"프로젝트를 찾을 수 없습니다.\"}"));
        }
    }

    @Test
    void 일반_회원은_목록과_단건_모두_403이다() throws Exception {
        save("prj_public", projectDoc("공개", true, false, "2026-11-01T12:00:00Z"));
        String general = AuthTestSessions.generalBearer(firestore);

        for (String path : List.of(LIST, LIST + "/prj_public")) {
            mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, general))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    @Test
    void 토큰이_없으면_목록과_단건_모두_401이다() throws Exception {
        for (String path : List.of(LIST, LIST + "/prj_public")) {
            mockMvc.perform(get(path))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        }
    }

    private MockHttpServletRequestBuilder asAdmin(MockHttpServletRequestBuilder request) {
        return request.header(HttpHeaders.AUTHORIZATION, AuthTestSessions.adminBearer(firestore));
    }

    private void save(String id, Map<String, Object> doc) throws Exception {
        firestore.collection(FirestoreProjectRepository.COLLECTION).document(id).set(doc).get();
    }

    private static Map<String, Object> projectDoc(String title, boolean isPublic, boolean deleted, String createdAt) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("title", title);
        doc.put("summary", "요약");
        doc.put("description", "상세 설명");
        doc.put("cohort", "4");
        doc.put("members", List.of("테스트 회원1"));
        doc.put("links", List.of(Map.of("label", "GitHub", "url", "https://github.com/example/repo")));
        doc.put("isPublic", isPublic);
        doc.put("deleted", deleted);
        doc.put("createdAt", Timestamp.parseTimestamp(createdAt));
        doc.put("createdBy", "usr_admin01");
        doc.put("updatedAt", Timestamp.parseTimestamp("2026-11-03T01:20:00Z"));
        doc.put("updatedBy", "usr_admin02");
        return doc;
    }
}
