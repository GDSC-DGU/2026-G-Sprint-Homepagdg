package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class UserListQueryTest {

    @Test
    void 조건을_생략하면_전체_회원의_첫_페이지를_20명씩_조회한다() {
        assertThat(UserListQuery.of(null, null, null, null))
                .isEqualTo(new UserListQuery(null, null, 1, 20));
    }

    @Test
    void 공백만_있는_검색어는_생략한_것으로_처리한다() {
        assertThat(UserListQuery.of(null, "  ", 2, 1).keyword()).isNull();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ADMIN", "GENERAL"})
    void 역할과_페이지_조건을_유지하고_검색어를_정규화한다(String role) {
        assertThat(UserListQuery.of(role, "  Member@Example.COM  ", 2, 100))
                .isEqualTo(new UserListQuery(role, "member@example.com", 2, 100));
    }

    @ParameterizedTest
    @CsvSource({
            "admin, 1, 20",
            "'', 1, 20",
            "GENERAL, 0, 20",
            "GENERAL, -1, 20",
            "ADMIN, 1, 0",
            "ADMIN, 1, -1",
            "ADMIN, 1, 101"
    })
    void 잘못된_역할이나_페이지_조건은_VALIDATION_FAILED로_거절한다(String role, int page, int pageSize) {
        assertThatThrownBy(() -> UserListQuery.of(role, null, page, pageSize))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.VALIDATION_FAILED);
    }
}
