package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.Locale;
import java.util.Set;

/** API-RCT-015 조회 조건. {@link #of}가 기본값을 채우고 값을 검사한다. 거르지 않는 조건은 null이다. */
public record ApplicantListQuery(
        Stage stage,
        String track,
        StageResult result,
        String scoringStatus,
        String keyword,
        String sort,
        boolean ascending,
        int page,
        int pageSize) {

    static final String SORT_SUBMITTED_AT = "submittedAt";
    static final String SORT_AI_SCORE = "aiScore";
    static final String SORT_NAME = "name";

    private static final int DEFAULT_PAGE_SIZE = 10;
    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> SORTS = Set.of(SORT_SUBMITTED_AT, SORT_AI_SCORE, SORT_NAME);
    private static final Set<String> SCORING_STATUSES = Set.of("PENDING", "RUNNING", "DONE", "FAILED");

    /** 빈 문자열은 보내지 않은 것으로 본다. 정렬 방향의 기본값은 이름만 오름차순이고 나머지는 내림차순이다. */
    static ApplicantListQuery of(Stage stage, String track, StageResult result, String scoringStatus, String keyword,
            String sort, String order, Integer page, Integer pageSize) {
        String scoring = blankToNull(scoringStatus);
        String sortBy = blankToNull(sort) == null ? SORT_SUBMITTED_AT : sort.strip();
        String direction = blankToNull(order) == null ? (sortBy.equals(SORT_NAME) ? "asc" : "desc") : order.strip();
        int pageNumber = page == null ? 1 : page;
        int size = pageSize == null ? DEFAULT_PAGE_SIZE : pageSize;
        if ((scoring != null && !SCORING_STATUSES.contains(scoring))
                || !SORTS.contains(sortBy)
                || !Set.of("asc", "desc").contains(direction)
                || pageNumber < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new ApiException(CommonErrorCode.VALIDATION_FAILED, "조회 조건을 확인해주세요.");
        }
        String word = blankToNull(keyword);
        return new ApplicantListQuery(stage == null ? Stage.DOCUMENT : stage, blankToNull(track), result, scoring,
                word == null ? null : word.toLowerCase(Locale.ROOT), sortBy, direction.equals("asc"),
                pageNumber, size);
    }

    boolean matches(ApplicantSummary applicant) {
        return (track == null || track.equals(applicant.track()))
                && (result == null || result == applicant.stages().get(stage).result())
                && (scoringStatus == null || scoringStatus.equals(applicant.scoringStatus()))
                && (keyword == null || contains(applicant.name()) || contains(applicant.major())
                        || contains(applicant.email()));
    }

    private boolean contains(String value) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(keyword);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
