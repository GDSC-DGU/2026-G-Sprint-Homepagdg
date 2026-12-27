package com.gdgocdgu.homepage.auth;

import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.firestore.Firestore;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** API-AUTH-008의 실제 세션 확인, Firestore 조회, HTTP 응답을 함께 검증한다. */
@SpringBootTest(properties = {
        TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY,
        "AUTH_GOOGLE_SUB_FIELD=googleSub",
        "app.firestore.project-id=demo-gdgoc-auth-008"
})
@AutoConfigureMockMvc
class UserListEmulatorTest {

    private static final String URL = "/api/v1/admin/users";

    @Autowired
    MockMvc mockMvc;
    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;

    @BeforeEach
    void prepare() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
    }

    @Test
    void 관리_유형별_인원수는_페이지_크기와_무관하고_삭제된_회원을_제외한다() throws Exception {
        String admin = TestAuth.seed(firestore, "ADMIN");
        saveMember("usr_1", "김회원", "2099000001", true);
        saveMember("usr_2", "이회원", "2099000002", false);
        FirestoreFutures.await(firestore.collection("users").document("usr_deleted")
                .set(Map.of("privacyState", "DELETED")));

        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, admin).param("pageSize", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.users.length()").value(1))
                .andExpect(jsonPath("$.data.pagination.totalCount").value(3));
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, admin)
                        .param("role", "ADMIN").param("pageSize", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.users[0].role").value("ADMIN"))
                .andExpect(jsonPath("$.data.pagination.totalCount").value(1));
    }

    @Test
    void 학번으로_검색한_동명이인을_회원_ID순으로_나누고_원본_학번을_숨긴다() throws Exception {
        String admin = TestAuth.seed(firestore, "ADMIN");
        saveMember("usr_2", "김회원", "2099000002", false);
        saveMember("usr_1", "김회원", "2099000001", true);
        saveMember("usr_3", "강회원", "2026000003", true);

        search(admin, 1).andExpect(jsonPath("$.data.users[0].userId").value("usr_1"))
                .andExpect(jsonPath("$.data.users[0].maskedStudentId").value("2099****01"))
                .andExpect(jsonPath("$.data.users[0].studentId").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.data.users[0].googleSub").doesNotHaveJsonPath());
        search(admin, 2).andExpect(jsonPath("$.data.users[0].userId").value("usr_2"))
                .andExpect(jsonPath("$.data.users[0].isActive").value(false))
                .andExpect(jsonPath("$.data.users[0].googleConnected").value(true))
                .andExpect(jsonPath("$.data.users[0].googleEmail").value("usr_2@google.example"));
    }

    @Test
    void 일반_회원은_조회할_수_없고_운영진의_세션이_무효화되면_재조회도_거절한다() throws Exception {
        String general = TestAuth.seed(firestore, "GENERAL");
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, general))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));

        String admin = TestAuth.seed(firestore, "ADMIN");
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isOk());
        FirestoreFutures.await(firestore.collection("users").document("test-member").update("authVersion", 1L));
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
    }

    private ResultActions search(String admin, int page) throws Exception {
        return mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, admin)
                        .param("role", "GENERAL").param("keyword", "99000")
                        .param("page", String.valueOf(page)).param("pageSize", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.pagination.totalCount").value(2))
                .andExpect(jsonPath("$.data.pagination.totalPages").value(2));
    }

    private void saveMember(String id, String name, String studentId, boolean active) {
        FirestoreFutures.await(firestore.collection("users").document(id).set(Map.of(
                "name", name, "studentId", studentId, "role", "GENERAL", "cohort", 5L,
                "isActive", active, "email", id + "@example.com", "googleSub", "subject-" + id,
                "googleEmail", id + "@google.example", "privacyState", "PRESENT")));
    }
}
