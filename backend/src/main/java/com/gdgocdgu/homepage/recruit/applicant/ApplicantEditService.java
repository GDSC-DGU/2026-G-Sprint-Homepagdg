package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/** 면접 일정 · 이메일 수정 · 지원서 삭제 (API-RCT-021 · 032 · 033). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class ApplicantEditService {

    static final int DEFAULT_DURATION_MIN = 30;
    static final int MAX_DURATION_MIN = 180;
    static final int TIME_STEP_MIN = 10;
    static final int LOCATION_MAX_LENGTH = 100;
    static final int MAX_INTERVIEWERS = 20;
    static final int REASON_MAX_LENGTH = 500;

    /** 문서 경로에 넣을 수 있는 userId 모양. */
    private static final Pattern USER_ID = Pattern.compile("(?!__)[A-Za-z0-9_-]{1,128}");

    private final ApplicantEditRepository repository;
    private final Clock clock;

    ApplicantEditService(ApplicantEditRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** API-RCT-021 */
    public InterviewResponse saveInterview(String aid, InterviewRequest request, AuthenticatedMember actor) {
        InterviewSchedule schedule = toSchedule(request);
        boolean noticeRequired = repository.saveInterview(aid, schedule, actor, clock.instant());
        return new InterviewResponse(aid, KstTime.format(schedule.startAt()), noticeRequired);
    }

    /** API-RCT-032 */
    public ApplicantEmailResponse changeEmail(String aid, ApplicantEmailRequest request, AuthenticatedMember actor) {
        String email = request == null ? null : IdentityNormalizer.email(request.email());
        if (email == null) {
            throw invalid("이메일 형식이 올바르지 않습니다.");
        }
        Instant now = clock.instant();
        repository.changeEmail(aid, email, actor, now);
        return new ApplicantEmailResponse(aid, email, KstTime.format(now));
    }

    /** API-RCT-033 */
    public void delete(String aid, ApplicationDeleteRequest request, AuthenticatedMember actor) {
        String reason = request == null || request.reason() == null ? "" : request.reason().strip();
        if (reason.isEmpty()) {
            throw invalid("삭제 사유를 입력해주세요.");
        }
        if (reason.length() > REASON_MAX_LENGTH) {
            throw invalid("삭제 사유는 " + REASON_MAX_LENGTH + "자 이내로 입력해주세요.");
        }
        repository.delete(aid, reason, actor, clock.instant());
    }

    private static InterviewSchedule toSchedule(InterviewRequest request) {
        if (request == null || request.startAt() == null) {
            throw invalid();
        }
        int durationMin = request.durationMin() == null ? DEFAULT_DURATION_MIN : request.durationMin();
        if (durationMin < TIME_STEP_MIN || durationMin > MAX_DURATION_MIN || durationMin % TIME_STEP_MIN != 0) {
            throw invalid();
        }
        String location = request.location() == null || request.location().isBlank()
                ? null : request.location().strip();
        if (location != null && location.length() > LOCATION_MAX_LENGTH) {
            throw invalid();
        }
        List<String> interviewers = request.interviewers();
        if (interviewers == null || interviewers.isEmpty() || interviewers.size() > MAX_INTERVIEWERS
                || interviewers.stream().anyMatch(id -> id == null || !USER_ID.matcher(id).matches())) {
            throw invalid();
        }
        return new InterviewSchedule(startAt(request.startAt()), durationMin, location,
                interviewers.stream().distinct().toList());
    }

    private static Instant startAt(String value) {
        OffsetDateTime startAt;
        try {
            startAt = OffsetDateTime.parse(value);
        } catch (DateTimeException e) {
            throw invalid();
        }
        // 연도 범위는 Firestore가 저장할 수 없는 값을 막기 위한 것이다.
        if (startAt.getYear() < 2000 || startAt.getYear() > 2999 || startAt.getNano() != 0
                || startAt.toEpochSecond() % (TIME_STEP_MIN * 60) != 0) {
            throw invalid();
        }
        return startAt.toInstant();
    }

    private static ApiException invalid() {
        return invalid("입력 값을 확인해주세요.");
    }

    private static ApiException invalid(String message) {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, message);
    }
}
