package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.Locale;

/** API-AUTH-008 사용자 목록 조회 조건. role과 keyword가 null이면 해당 조건으로 거르지 않는다. */
record UserListQuery(String role, String keyword, int page, int pageSize) {

    private static final int DEFAULT_PAGE_SIZE = 20;
    private static final int MAX_PAGE_SIZE = 100;

    static UserListQuery of(String role, String keyword, Integer page, Integer pageSize) {
        int pageNumber = page == null ? 1 : page;
        int size = pageSize == null ? DEFAULT_PAGE_SIZE : pageSize;
        if (role != null && !"ADMIN".equals(role) && !"GENERAL".equals(role)) {
            throw new ApiException(CommonErrorCode.VALIDATION_FAILED);
        }
        if (pageNumber < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(CommonErrorCode.VALIDATION_FAILED);
        }

        String word = keyword == null || keyword.isBlank() ? null : keyword.strip().toLowerCase(Locale.ROOT);
        return new UserListQuery(role, word, pageNumber, size);
    }

    boolean matches(UserListRepository.Member member) {
        return keyword == null || contains(member.name()) || contains(member.studentId())
                || contains(member.email()) || contains(member.googleEmail());
    }

    private boolean contains(String value) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(keyword);
    }
}
