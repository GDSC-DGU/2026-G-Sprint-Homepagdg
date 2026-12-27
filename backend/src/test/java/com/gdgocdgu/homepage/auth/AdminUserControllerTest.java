package com.gdgocdgu.homepage.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.support.TestAuth;
import com.google.cloud.firestore.Firestore;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY})
@AutoConfigureMockMvc
class AdminUserControllerTest {

    private static final String URL = "/api/v1/admin/users";
    private static final String RESEND_URL = URL + "/usr_target/invitations";
    private static final String UNLINK_URL = URL + "/usr_target/google-account";
    private static final String BODY = """
            {"name":"테스트 회원","studentId":"2099000001","email":"member@example.com","role":"GENERAL","cohort":5}
            """;

    @Autowired
    MockMvc mockMvc;
    @MockitoBean
    Firestore firestore;
    @MockitoBean
    UserRegistrationService service;
    @MockitoBean
    InvitationService invitations;
    @MockitoBean
    UserListRepository userList;

    @Test
    void 운영진은_기본_페이지에서_학번이_가려진_회원_목록을_받는다() throws Exception {
        when(userList.findByRole(null)).thenReturn(List.of(
                new UserListRepository.Member("usr_1", "홍길동", "2099000001", "member@example.com",
                        null, "GENERAL", 5L, true, false)));

        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().json("""
                        {
                          "success": true,
                          "data": {
                            "users": [{
                              "userId": "usr_1", "name": "홍길동", "maskedStudentId": "2099****01",
                              "email": "member@example.com", "googleEmail": null,
                              "role": "GENERAL", "cohort": 5, "isActive": true, "googleConnected": false
                            }],
                            "pagination": {"page": 1, "pageSize": 20, "totalCount": 1, "totalPages": 1}
                          }
                        }
                        """, JsonCompareMode.STRICT));
    }

    @Test
    void 역할과_검색어를_적용하고_정렬한_결과에서_요청한_페이지를_반환한다() throws Exception {
        when(userList.findByRole("GENERAL")).thenReturn(List.of(
                new UserListRepository.Member("usr_2", "이회원", "2099000002", "b@example.com",
                        "member2@example.com", "GENERAL", 4L, false, true),
                new UserListRepository.Member("usr_1", "김회원", "2099000001", "a@example.com",
                        "member1@example.com", "GENERAL", 5L, true, true),
                new UserListRepository.Member("usr_3", "강회원", "2099000003", "c@example.com",
                        null, "GENERAL", 5L, true, false)));

        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN"))
                        .param("role", "GENERAL").param("keyword", " MEMBER ")
                        .param("page", "2").param("pageSize", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.users.length()").value(1))
                .andExpect(jsonPath("$.data.users[0].userId").value("usr_2"))
                .andExpect(jsonPath("$.data.users[0].isActive").value(false))
                .andExpect(jsonPath("$.data.users[0].googleConnected").value(true))
                .andExpect(jsonPath("$.data.users[0].googleEmail").value("member2@example.com"))
                .andExpect(jsonPath("$.data.pagination.page").value(2))
                .andExpect(jsonPath("$.data.pagination.pageSize").value(1))
                .andExpect(jsonPath("$.data.pagination.totalCount").value(2))
                .andExpect(jsonPath("$.data.pagination.totalPages").value(2));
    }

    @Test
    void 검색_결과가_없어도_빈_배열과_페이지_정보를_반환한다() throws Exception {
        when(userList.findByRole("ADMIN")).thenReturn(List.of());
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN"))
                        .param("role", "ADMIN").param("keyword", "없는 이름"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.users").isEmpty())
                .andExpect(jsonPath("$.data.pagination.totalCount").value(0))
                .andExpect(jsonPath("$.data.pagination.totalPages").value(0));
    }

    @ParameterizedTest
    @CsvSource({"role,admin", "page,0", "page,abc", "pageSize,0", "pageSize,101", "pageSize,1.5"})
    void 잘못된_조회_조건은_회원_목록을_읽기_전에_400으로_거절한다(String key, String value) throws Exception {
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN"))
                        .param(key, value))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.message").value("요청 형식이 올바르지 않습니다."));
        verifyNoInteractions(userList);
    }

    @Test
    void 로그인_정보가_없거나_무효이면_회원_목록_조회에_401을_반환한다() throws Exception {
        mockMvc.perform(get(URL))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, "Bearer invalid"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        verifyNoInteractions(userList);
    }

    @Test
    void 일반_회원의_목록_조회는_403으로_거절한다() throws Exception {
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(userList);
    }

    @Test
    void 회원_조회_실패시_내부_오류_내용을_노출하지_않는다() throws Exception {
        when(userList.findByRole(null)).thenThrow(new IllegalStateException("Firestore 조회 실패"));
        mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.message").value("서버 오류가 발생했습니다."))
                .andExpect(jsonPath("$.data").doesNotHaveJsonPath());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 연결_해제_성공시_초대_발송_결과를_함께_반환한다(boolean sent) throws Exception {
        when(invitations.unlinkGoogle(org.mockito.ArgumentMatchers.eq("usr_target"), any(AuthenticatedMember.class)))
                .thenReturn(sent);
        mockMvc.perform(delete(UNLINK_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.invitationEmailSent").value(sent));
    }

    @Test
    void 로그인하지_않았거나_일반_회원이면_연결을_해제할_수_없다() throws Exception {
        mockMvc.perform(delete(UNLINK_URL)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete(UNLINK_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(invitations);
    }

    @ParameterizedTest
    @EnumSource(value = AuthErrorCode.class, names = {"USER_NOT_FOUND", "USER_ALREADY_UNLINKED"})
    void 연결_해제_대상이_없거나_이미_해제된_경우_오류를_반환한다(AuthErrorCode error) throws Exception {
        when(invitations.unlinkGoogle(any(), any())).thenThrow(new ApiException(error));
        mockMvc.perform(delete(UNLINK_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().is(error.status().value()))
                .andExpect(jsonPath("$.code").value(error.code()));
    }

    @Test
    void 운영진은_초대_메일을_다시_보낼_수_있다() throws Exception {
        mockMvc.perform(post(RESEND_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").hasJsonPath())
                .andExpect(jsonPath("$.data").isEmpty());
        verify(invitations).resend(org.mockito.ArgumentMatchers.eq("usr_target"), any(AuthenticatedMember.class));
    }

    @Test
    void 재발송은_운영진만_가능하다() throws Exception {
        mockMvc.perform(post(RESEND_URL)).andExpect(status().isUnauthorized());
        mockMvc.perform(post(RESEND_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "GENERAL")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(invitations);
    }

    @ParameterizedTest
    @EnumSource(value = AuthErrorCode.class, names = {"USER_NOT_FOUND", "USER_INACTIVE", "USER_ALREADY_LINKED",
            "INVITATION_RESEND_TOO_SOON", "MAIL_SEND_FAILED"})
    void 재발송에_실패하면_명세의_오류를_반환한다(AuthErrorCode error) throws Exception {
        doThrow(new ApiException(error)).when(invitations).resend(any(), any());
        mockMvc.perform(post(RESEND_URL).header(HttpHeaders.AUTHORIZATION, TestAuth.stub(firestore, "ADMIN")))
                .andExpect(status().is(error.status().value()))
                .andExpect(jsonPath("$.code").value(error.code()));
    }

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
