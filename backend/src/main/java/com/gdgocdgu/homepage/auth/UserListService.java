package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.text.Collator;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import org.springframework.stereotype.Service;

@Service
class UserListService {

    private final UserListRepository repository;
    private final AccessAuthenticationService authentication;

    UserListService(UserListRepository repository, AccessAuthenticationService authentication) {
        this.repository = repository;
        this.authentication = authentication;
    }

    UserListResponse list(UserListQuery query, AuthenticatedMember actor) {
        if (actor == null || actor.userId() == null || actor.userId().isBlank()) {
            throw new ApiException(CommonErrorCode.AUTH_REQUIRED);
        }
        authentication.requireAdmin(actor);

        var order = Comparator.comparing(UserListRepository.Member::name, Collator.getInstance(Locale.KOREAN))
                .thenComparing(UserListRepository.Member::userId);
        List<UserListRepository.Member> matches = repository.findByRole(query.role()).stream()
                .filter(query::matches)
                .sorted(order)
                .toList();

        int total = matches.size();
        int size = query.pageSize();
        int totalPages = Math.ceilDiv(total, size);
        // 큰 페이지 번호도 오버플로 없이 빈 목록으로 처리한다.
        int start = (int) Math.min((long) (query.page() - 1) * size, total);
        int end = start + Math.min(size, total - start);
        List<UserListResponse.Row> rows = matches.subList(start, end).stream()
                .map(UserListResponse.Row::from)
                .toList();
        return new UserListResponse(rows, new UserListResponse.Pagination(query.page(), size, total, totalPages));
    }
}
