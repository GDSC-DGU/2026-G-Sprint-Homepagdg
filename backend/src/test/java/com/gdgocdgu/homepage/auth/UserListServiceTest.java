package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.auth.UserListRepository.Member;
import com.gdgocdgu.homepage.auth.UserListResponse.Pagination;
import com.gdgocdgu.homepage.auth.UserListResponse.Row;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class UserListServiceTest {

    private static final AuthenticatedMember ADMIN = new AuthenticatedMember("usr_admin", "운영진", "ADMIN");
    private final UserListRepository repository = mock(UserListRepository.class);
    private final UserListService service = new UserListService(repository, new AccessAuthenticationService(null, null));

    @Test
    void 운영진만_회원_목록을_조회할_수_있다() {
        UserListQuery query = UserListQuery.of(null, null, null, null);
        assertThatThrownBy(() -> service.list(query, null))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.AUTH_REQUIRED);
        assertThatThrownBy(() -> service.list(query, new AuthenticatedMember("usr_1", "회원", "GENERAL")))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(CommonErrorCode.FORBIDDEN);
        verifyNoInteractions(repository);
    }

    @ParameterizedTest
    @ValueSource(strings = {"길동", "99000", "MEMBER@", "  Google.Example "})
    void 이름과_원본_학번과_두_이메일을_부분_검색하고_응답의_학번은_가린다(String keyword) {
        when(repository.findByRole("GENERAL")).thenReturn(List.of(
                new Member("usr_1", "홍길동", "2099000001", "member@example.com", "test@google.example",
                        "GENERAL", 5L, false, true),
                new Member("usr_2", "김회원", "2026000002", "other@example.com", null, "GENERAL", 4L, true, false)));

        var result = service.list(UserListQuery.of("GENERAL", keyword, 1, 1), ADMIN);

        assertThat(result.users()).containsExactly(new Row("usr_1", "홍길동", "2099****01", "member@example.com",
                "test@google.example", "GENERAL", 5L, false, true));
        assertThat(result.pagination()).isEqualTo(new Pagination(1, 1, 1, 1));
    }

    @Test
    void 검색한_전체_결과를_이름과_회원_ID로_정렬한_뒤_페이지를_나눈다() {
        when(repository.findByRole(null)).thenReturn(List.of(
                member("usr_3", "홍회원"), member("usr_2", "김회원"), member("usr_4", "이운영"), member("usr_1", "김회원")));

        var first = service.list(UserListQuery.of(null, "회원", 1, 2), ADMIN);
        var last = service.list(UserListQuery.of(null, "회원", 2, 2), ADMIN);

        assertThat(first.users()).extracting(Row::userId).containsExactly("usr_1", "usr_2");
        assertThat(first.pagination()).isEqualTo(new Pagination(1, 2, 3, 2));
        assertThat(last.users()).extracting(Row::userId).containsExactly("usr_3");
        assertThat(last.pagination()).isEqualTo(new Pagination(2, 2, 3, 2));
    }

    @Test
    void 검색_결과가_없거나_페이지가_범위를_넘으면_빈_목록을_반환한다() {
        when(repository.findByRole(null)).thenReturn(List.of(member("usr_1", "김회원")));
        var empty = service.list(UserListQuery.of(null, "없는 이름", null, null), ADMIN);
        var beyond = service.list(UserListQuery.of(null, null, Integer.MAX_VALUE, 100), ADMIN);

        assertThat(empty.users()).isEmpty();
        assertThat(empty.pagination()).isEqualTo(new Pagination(1, 20, 0, 0));
        assertThat(beyond.users()).isEmpty();
        assertThat(beyond.pagination()).isEqualTo(new Pagination(Integer.MAX_VALUE, 100, 1, 1));
    }

    private Member member(String id, String name) {
        return new Member(id, name, null, null, null, "GENERAL", null, true, false);
    }
}
