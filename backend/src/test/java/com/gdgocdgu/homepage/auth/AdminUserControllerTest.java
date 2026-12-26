package com.gdgocdgu.homepage.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.firestore.Firestore;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class AdminUserControllerTest {

    private static final String URL = "/api/v1/admin/users";
    private static final String BODY = """
            {"name":"테스트 회원","studentId":"2099000001","email":"member@example.com","role":"GENERAL","cohort":5}
            """;

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    Firestore firestore;
    @MockitoBean
    UserRegistrationService service;

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 등록에_성공하면_메일_발송_결과와_함께_201을_반환한다(boolean sent) throws Exception {
        when(service.register(any(CreateUserRequest.class), any(AuthenticatedMember.class)))
                .thenReturn(new UserRegistrationService.RegistrationResult("usr_created", sent));

        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.userId").value("usr_created"))
                .andExpect(jsonPath("$.data.invitationEmailSent").value(sent));
    }

    @Test
    void 로그인하지_않으면_401을_반환한다() throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        verifyNoInteractions(service);
    }

    @Test
    void 일반_회원이면_403을_반환한다() throws Exception {
        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(service);
    }

    @Test
    void 중복_이메일이면_409를_반환한다() throws Exception {
        when(service.register(any(CreateUserRequest.class), any(AuthenticatedMember.class)))
                .thenThrow(new ApiException(AuthErrorCode.EMAIL_ALREADY_EXISTS));

        mockMvc.perform(post(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_EXISTS"));
    }
}
