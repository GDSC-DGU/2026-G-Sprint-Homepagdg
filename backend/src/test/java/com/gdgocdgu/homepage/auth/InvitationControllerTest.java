package com.gdgocdgu.homepage.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.security.SecureTokens;
import java.time.Instant;
import java.util.Optional;
import com.gdgocdgu.homepage.support.TestAuth;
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

@SpringBootTest(properties = {TestAuth.SECRET_PROPERTY, "app.auth.allowed-origins=https://frontend.example.test",
        "app.auth.refresh-cookie-secure=true"})
@AutoConfigureMockMvc
class InvitationControllerTest {

    private static final String URL = "/api/v1/auth/invitations/verify";
    private static final String TOKEN = SecureTokens.randomToken();
    private static final String BODY = "{\"invitationToken\":\"" + TOKEN + "\"}";
    private static final String ACCEPT_URL = "/api/v1/auth/invitations/accept";
    private static final String ACCEPT_BODY = "{\"invitationToken\":\"" + TOKEN + "\",\"idToken\":\"test-google-token\"}";
    private static final GoogleTokenVerifier.GoogleAccount ACCOUNT =
            new GoogleTokenVerifier.GoogleAccount("test-sub", "google@example.com");

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    InvitationRepository repository;
    @MockitoBean
    GoogleTokenVerifier googleVerifier;

    @Test
    void 계정_연결에_성공하면_기존_로그인과_같은_응답과_쿠키를_반환한다() throws Exception {
        when(googleVerifier.verifyAccount("test-google-token")).thenReturn(Optional.of(ACCOUNT));
        when(repository.accept(eq(SecureTokens.hash(TOKEN)), eq(ACCOUNT), any())).thenAnswer(call -> {
            java.util.function.Function<LoginMember, LoginSession> issuer = call.getArgument(2);
            return issuer.apply(new LoginMember("usr_test", "테스트 회원", "GENERAL", true, 0));
        });

        mockMvc.perform(post(ACCEPT_URL).header(HttpHeaders.ORIGIN, "https://frontend.example.test")
                        .contentType(MediaType.APPLICATION_JSON).content(ACCEPT_BODY))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("refreshToken=")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("HttpOnly")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Secure")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("SameSite=Lax")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Path=/api/v1/auth")))
                .andExpect(header().string(HttpHeaders.SET_COOKIE, containsString("Max-Age=3600")))
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").isString())
                .andExpect(jsonPath("$.data.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.data.expiresIn").value(900))
                .andExpect(jsonPath("$.data.sessionExpiresAt").isString())
                .andExpect(jsonPath("$.data.user.userId").value("usr_test"))
                .andExpect(jsonPath("$.data.user.role").value("GENERAL"))
                .andExpect(jsonPath("$.data.refreshToken").doesNotExist());
        verify(googleVerifier).verifyAccount("test-google-token");
    }

    @Test
    void 잘못된_Google_토큰이면_연결_전에_401을_반환한다() throws Exception {
        when(googleVerifier.verifyAccount("test-google-token")).thenReturn(Optional.empty());
        mockMvc.perform(post(ACCEPT_URL).contentType(MediaType.APPLICATION_JSON).content(ACCEPT_BODY))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_GOOGLE_TOKEN"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));
        verifyNoInteractions(repository);
    }

    @Test
    void 허용되지_않은_출처는_검증_전에_거부한다() throws Exception {
        mockMvc.perform(post(ACCEPT_URL).header(HttpHeaders.ORIGIN, "https://other.example.test")
                        .contentType(MediaType.APPLICATION_JSON).content(ACCEPT_BODY))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("INVALID_ORIGIN"))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));
        verifyNoInteractions(googleVerifier, repository);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{}", "{\"idToken\":\"test\"}", "{\"invitationToken\":\"abc\",\"idToken\":\"test\"}"})
    void 연결_요청의_필수값이나_형식이_잘못되면_400을_반환한다(String body) throws Exception {
        mockMvc.perform(post(ACCEPT_URL).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        verifyNoInteractions(googleVerifier, repository);
    }

    @ParameterizedTest
    @org.junit.jupiter.params.provider.EnumSource(value = AuthErrorCode.class,
            names = {"GOOGLE_ACCOUNT_ALREADY_LINKED", "INVITATION_UNAVAILABLE", "USER_INACTIVE"})
    void 계정_연결에_실패하면_오류를_반환하고_쿠키를_발급하지_않는다(AuthErrorCode error) throws Exception {
        when(googleVerifier.verifyAccount("test-google-token")).thenReturn(Optional.of(ACCOUNT));
        when(repository.accept(eq(SecureTokens.hash(TOKEN)), eq(ACCOUNT), any())).thenThrow(new ApiException(error));
        mockMvc.perform(post(ACCEPT_URL).contentType(MediaType.APPLICATION_JSON).content(ACCEPT_BODY))
                .andExpect(status().is(error.status().value()))
                .andExpect(jsonPath("$.code").value(error.code()))
                .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE));
    }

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
