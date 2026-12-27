package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import java.util.List;
import java.util.Objects;

/** API-AUTH-008 응답. 검색에 사용한 원본 학번과 Google 식별자는 응답에 포함하지 않는다. */
public record UserListResponse(List<Row> users, Pagination pagination) {

    public record Row(String userId, String name, String maskedStudentId, String email, String googleEmail,
                      String role, Long cohort, boolean isActive, boolean googleConnected) {

        static Row from(UserListRepository.Member member) {
            // 초기 회원 문서에는 학번, 등록 이메일, 기수가 없을 수 있다.
            String maskedId = IdentityNormalizer.maskedStudentId(member.studentId());
            return new Row(member.userId(), member.name(), Objects.requireNonNullElse(maskedId, ""),
                    Objects.requireNonNullElse(member.email(), ""), member.googleEmail(), member.role(),
                    member.cohort(), member.isActive(), member.googleConnected());
        }
    }

    public record Pagination(int page, int pageSize, int totalCount, int totalPages) {
    }
}
