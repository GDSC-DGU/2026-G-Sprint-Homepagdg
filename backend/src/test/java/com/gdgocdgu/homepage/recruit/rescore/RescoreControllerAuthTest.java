package com.gdgocdgu.homepage.recruit.rescore;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.firestore.Firestore;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** 재채점 API의 운영진 권한(@AdminOnly)을 확인한다. 서비스와 Firestore는 mock이라 에뮬레이터 없이 돈다. */
@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class RescoreControllerAuthTest {

    private static final String URL = "/api/v1/admin/applications/a_1/rescore";

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    Firestore firestore;
    @MockitoBean
    RescoreService rescoreService;

    @Test
    void 토큰_없이_요청하면_401이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(post(URL))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        verifyNoInteractions(rescoreService);
    }

    @Test
    void 일반_회원이_요청하면_403이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(rescoreService);
    }
}
