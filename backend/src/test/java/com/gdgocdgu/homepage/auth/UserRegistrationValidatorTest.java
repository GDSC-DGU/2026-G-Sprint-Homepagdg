package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

class UserRegistrationValidatorTest {

    private final ObjectMapper mapper = JsonMapper.builder().build();

    @ParameterizedTest
    @ValueSource(strings = {"GENERAL", "ADMIN"})
    void 유효한_요청은_이름과_이메일을_정규화한다(String role) {
        CreateUserRequest request = new CreateUserRequest(
                "  테스트 회원  ", "2099000001", "  Member@Example.COM  ", role, 5);

        assertThat(UserRegistrationValidator.validate(request)).isEqualTo(new CreateUserRequest(
                "테스트 회원", "2099000001", "member@example.com", role, 5));
    }

    @ParameterizedTest
    @MethodSource("invalidRequests")
    void 필수값이나_형식이_잘못되면_VALIDATION_FAILED(CreateUserRequest request) {
        assertThatThrownBy(() -> UserRegistrationValidator.validate(request))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.VALIDATION_FAILED);
    }

    static Stream<CreateUserRequest> invalidRequests() {
        return Stream.of(
                null,
                new CreateUserRequest(null, "2099000001", "member@example.com", "GENERAL", 5),
                new CreateUserRequest("  ", "2099000001", "member@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", null, "member@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", "209900001", "member@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", "209900000a", "member@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", " 2099000001", "member@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", "2099000001", null, "GENERAL", 5),
                new CreateUserRequest("회원", "2099000001", "invalid-email", "GENERAL", 5),
                new CreateUserRequest("회원", "2099000001", "a".repeat(245) + "@example.com", "GENERAL", 5),
                new CreateUserRequest("회원", "2099000001", "member@example.com", null, 5),
                new CreateUserRequest("회원", "2099000001", "member@example.com", "admin", 5),
                new CreateUserRequest("회원", "2099000001", "member@example.com", "GENERAL", null),
                new CreateUserRequest("회원", "2099000001", "member@example.com", "GENERAL", 0),
                new CreateUserRequest("회원", "2099000001", "member@example.com", "GENERAL", -1));
    }

    @Test
    void 명세의_JSON을_사용자_등록_요청으로_읽는다() {
        String json = """
                {"name":"테스트 회원","studentId":"2099000001","email":"member@example.com","role":"GENERAL","cohort":5}
                """;

        assertThat(UserRegistrationValidator.validate(mapper.readValue(json, CreateUserRequest.class)))
                .isEqualTo(new CreateUserRequest("테스트 회원", "2099000001", "member@example.com", "GENERAL", 5));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"studentId\":2099000001}",
            "{\"name\":true}",
            "{\"email\":123}",
            "{\"role\":false}",
            "{\"cohort\":\"5\"}",
            "{\"cohort\":5.5}",
            "{\"cohort\":true}",
            "{\"cohort\":2147483648}"
    })
    void 잘못된_JSON_타입을_자동_변환하지_않는다(String json) {
        assertThatThrownBy(() -> mapper.readValue(json, CreateUserRequest.class))
                .isInstanceOf(JacksonException.class);
    }
}
