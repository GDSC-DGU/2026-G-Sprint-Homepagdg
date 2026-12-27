package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.ApplicationForm;
import com.gdgocdgu.homepage.recruit.FormVersionRepository;
import com.gdgocdgu.homepage.recruit.Pagination;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import org.springframework.stereotype.Service;

/** 지원자 목록 · 상세 (API-RCT-015 · 016). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class ApplicantService {

    private final ApplicantRepository applicantRepository;
    private final FormVersionRepository formVersionRepository;

    public ApplicantService(ApplicantRepository applicantRepository, FormVersionRepository formVersionRepository) {
        this.applicantRepository = applicantRepository;
        this.formVersionRepository = formVersionRepository;
    }

    /**
     * API-RCT-015. 이름 · 학과 · 이메일 부분 검색은 Firestore가 지원하지 않고 회차당 지원서가 수백 건 이하라,
     * 회차의 지원서를 한 번 읽어 메모리에서 거르고 정렬하고 자른다(rct-data-model.md 5장).
     */
    public ApplicantListResponse list(String rid, ApplicantListQuery query) {
        Map<Stage, StageLock> locks = applicantRepository.findLocks(rid)
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차가 없습니다."));
        List<ApplicantSummary> inStage = applicantRepository.findActive(rid).stream()
                .filter(applicant -> applicant.isIn(query.stage()))
                .toList();
        List<ApplicantSummary> matched = inStage.stream()
                .filter(query::matches)
                .sorted(order(query))
                .toList();
        List<ApplicantListResponse.Row> rows = matched.stream()
                .skip((long) (query.page() - 1) * query.pageSize())
                .limit(query.pageSize())
                .map(applicant -> ApplicantListResponse.Row.of(applicant, query.stage()))
                .toList();
        return new ApplicantListResponse(rows, Pagination.of(query.page(), query.pageSize(), matched.size()),
                ApplicantListResponse.Summary.of(inStage, query.stage()), locks.get(query.stage()));
    }

    /** API-RCT-016. 문항 제목은 지금 게시된 폼이 아니라 지원자가 제출한 폼 버전에서 찾는다. */
    public ApplicationDetailResponse get(String aid) {
        ApplicationRecord application = applicantRepository.find(aid)
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "지원서를 찾을 수 없습니다."));
        ApplicationForm form = formVersionRepository.find(application.rid(), application.formVersion())
                .orElseThrow(() -> new IllegalStateException("applications/" + aid + " 가 제출한 폼 버전이 없습니다."));
        Map<Stage, StageLock> locks = applicantRepository.findLocks(application.rid())
                .orElseThrow(() -> new IllegalStateException("applications/" + aid + " 의 회차 문서가 없습니다."));
        return ApplicationDetailResponse.of(application, form, locks);
    }

    /** 값이 같으면 최신 제출순, 그다음 aid로 순서를 고정해 페이지가 바뀌어도 겹치거나 빠지지 않게 한다. */
    private static Comparator<ApplicantSummary> order(ApplicantListQuery query) {
        Comparator<ApplicantSummary> primary = switch (query.sort()) {
            // 점수가 없는 지원서는 정렬 방향과 상관없이 맨 뒤
            case ApplicantListQuery.SORT_AI_SCORE -> nullsLast(ApplicantSummary::aiScore, query.ascending());
            case ApplicantListQuery.SORT_NAME -> nullsLast(ApplicantSummary::name, query.ascending());
            default -> nullsLast(ApplicantSummary::submittedAt, query.ascending());
        };
        return primary
                .thenComparing(ApplicantSummary::submittedAt, Comparator.reverseOrder())
                .thenComparing(ApplicantSummary::aid);
    }

    private static <T extends Comparable<? super T>> Comparator<ApplicantSummary> nullsLast(
            Function<ApplicantSummary, T> key, boolean ascending) {
        Comparator<T> direction = ascending ? Comparator.naturalOrder() : Comparator.reverseOrder();
        return Comparator.comparing(key, Comparator.nullsLast(direction));
    }
}
