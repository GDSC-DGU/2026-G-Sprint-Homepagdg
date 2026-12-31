package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/** 검토 메모 · 전형 결과 · 전형 확정 (API-RCT-018 · 019 · 020). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class ApplicantReviewService {

    static final int MEMO_MAX_LENGTH = 1000;
    static final int REASON_MAX_LENGTH = 500;
    static final int MAX_CHANGES = 500;

    private final ApplicantReviewRepository reviewRepository;
    private final ApplicantRepository applicantRepository;
    private final Clock clock;

    public ApplicantReviewService(ApplicantReviewRepository reviewRepository,
            ApplicantRepository applicantRepository, Clock clock) {
        this.reviewRepository = reviewRepository;
        this.applicantRepository = applicantRepository;
        this.clock = clock;
    }

    /** API-RCT-018 */
    public ReviewResponse saveReview(String aid, ReviewRequest request, AuthenticatedMember reviewer) {
        if (request == null) {
            throw invalid("입력 값을 확인해주세요.");
        }
        String memo = request.memo() == null ? "" : request.memo().strip();
        if (memo.length() > MEMO_MAX_LENGTH) {
            throw invalid("메모는 " + MEMO_MAX_LENGTH + "자 이내로 입력해주세요.");
        }
        Integer score = request.manualScore();
        if (score != null && (score < 0 || score > 100)) {
            throw invalid("점수는 0~100 사이여야 합니다.");
        }
        Instant now = clock.instant();
        reviewRepository.saveReview(aid, memo, score, reviewer, now);
        return new ReviewResponse(aid, KstTime.format(now));
    }

    /** API-RCT-019 */
    public ResultChangeResponse changeResults(String rid, ResultChangeRequest request, AuthenticatedMember actor) {
        if (request == null || request.changes() == null || request.changes().isEmpty()
                || request.changes().size() > MAX_CHANGES) {
            throw invalid("한 번에 1~" + MAX_CHANGES + "건을 바꿀 수 있습니다.");
        }
        Stage stage = parse(Stage.class, request.stage());
        Map<String, StageResult> changes = new LinkedHashMap<>();
        for (ResultChangeRequest.Change change : request.changes()) {
            // 같은 지원서가 두 번 있으면 어느 결과가 맞는지 알 수 없다.
            if (change == null || change.aid() == null || change.aid().isBlank()
                    || changes.put(change.aid(), parse(StageResult.class, change.result())) != null) {
                throw invalid("입력 값을 확인해주세요.");
            }
        }
        List<ResultChangeResponse.Skipped> skipped =
                reviewRepository.changeResults(rid, stage, changes, actor, clock.instant());
        Set<String> skippedAids = skipped.stream().map(ResultChangeResponse.Skipped::aid).collect(Collectors.toSet());
        List<ApplicantSummary> inStage = applicantRepository.findActive(rid).stream()
                .filter(applicant -> applicant.isIn(stage))
                .toList();
        return new ResultChangeResponse(
                changes.keySet().stream().filter(aid -> !skippedAids.contains(aid)).toList(),
                skipped,
                ApplicantListResponse.Summary.of(inStage, stage));
    }

    /** API-RCT-020 */
    public StageLockResponse setLock(String rid, Stage stage, StageLockRequest request, AuthenticatedMember actor) {
        if (request == null || request.locked() == null) {
            throw invalid("입력 값을 확인해주세요.");
        }
        Instant now = clock.instant();
        if (request.locked()) {
            return StageLockResponse.of(stage, reviewRepository.lock(rid, stage, actor, now));
        }
        String reason = request.reason() == null ? "" : request.reason().strip();
        if (reason.isEmpty()) {
            throw invalid("해제 사유를 입력해주세요.");
        }
        if (reason.length() > REASON_MAX_LENGTH) {
            throw invalid("해제 사유는 " + REASON_MAX_LENGTH + "자 이내로 입력해주세요.");
        }
        return StageLockResponse.of(stage, reviewRepository.unlock(rid, stage, reason, actor, now));
    }

    private static <E extends Enum<E>> E parse(Class<E> type, String value) {
        for (E constant : type.getEnumConstants()) {
            if (constant.name().equals(value)) {
                return constant;
            }
        }
        throw invalid("입력 값을 확인해주세요.");
    }

    private static ApiException invalid(String message) {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, message);
    }
}
