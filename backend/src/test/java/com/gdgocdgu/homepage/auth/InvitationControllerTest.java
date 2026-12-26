package com.gdgocdgu.homepage.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.security.SecureTokens;
import java.time.Instant;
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

@SpringBootTest
@AutoConfigureMockMvc
class InvitationControllerTest {

    private static final String URL = "/api/v1/auth/invitations/verify";
    private static final String TOKEN = SecureTokens.randomToken();
    private static final String BODY = "{\"invitationToken\":\"" + TOKEN + "\"}";

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    InvitationRepository repository;

    @Test
    void 로그인_없이_이름과_가린_학번만_조회한다() throws Exception {
        when(repository.findInvitee(eq(SecureTokens.hash(TOKEN)), any(Instant.class)))
                .thenReturn(new InvitationRepository.InviteeDetails("테스트 회원", "2022123444"));

        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.name").value("테스트 회원"))
                .andExpect(jsonPath("$.data.maskedStudentId").value("2022****44"))
                .andExpect(jsonPath("$.data.length()").value(2));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"invitationToken\":null}", "{\"invitationToken\":\" \"}",
            "{\"invitationToken\":\"abc\"}", "{\"invitationToken\":123}"})
    void 잘못된_토큰은_조회_전에_400을_반환한다(String body) throws Exception {
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(repository);
    }

    @Test
    void 비활성_회원은_403을_반환한다() throws Exception {
        when(repository.findInvitee(eq(SecureTokens.hash(TOKEN)), any(Instant.class)))
                .thenThrow(new ApiException(AuthErrorCode.USER_INACTIVE));
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("USER_INACTIVE"));
    }

    @Test
    void 사용할_수_없는_초대는_410을_반환한다() throws Exception {
        when(repository.findInvitee(eq(SecureTokens.hash(TOKEN)), any(Instant.class)))
                .thenThrow(new ApiException(AuthErrorCode.INVITATION_UNAVAILABLE));
        mockMvc.perform(post(URL).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("INVITATION_UNAVAILABLE"));
    }
}
