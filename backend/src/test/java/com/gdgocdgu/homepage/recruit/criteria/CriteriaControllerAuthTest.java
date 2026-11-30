package com.gdgocdgu.homepage.recruit.criteria;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.firestore.Firestore;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** 평가 기준 API의 운영진 권한(@AdminOnly)을 확인한다. 서비스와 Firestore는 mock이라 에뮬레이터 없이 돈다. */
@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class CriteriaControllerAuthTest {

    private static final String URL = "/api/v1/admin/recruitments/rct_5/criteria";
    private static final String BODY = "{\"items\":[]}";

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    Firestore firestore;
    @MockitoBean
    CriteriaService criteriaService;

    @Test
    void 토큰_없이_조회하면_401이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(get(URL))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        verifyNoInteractions(criteriaService);
    }

    @Test
    void 토큰_없이_저장하면_401이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(put(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        verifyNoInteractions(criteriaService);
    }

    @Test
    void 일반_회원이_조회하면_403이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(criteriaService);
    }

    @Test
    void 일반_회원이_저장하면_403이고_서비스를_부르지_않는다() throws Exception {
        mockMvc.perform(put(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(criteriaService);
    }
}
