package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.auth.CreateUserRequest;
import com.gdgocdgu.homepage.auth.UserRegistrationService;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationRepository.Candidate;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationRepository.ExistingMember;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationResponse.Item;
import com.gdgocdgu.homepage.recruit.applicant.MemberRegistrationResponse.Status;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

/**
 * 최종 합격자를 회원으로 등록한다 (API-RCT-027). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다.
 * 회원 생성과 초대 메일은 AUTH-010의 {@link UserRegistrationService}가 한 명씩 처리한다. 한 명이 실패해도 나머지는 계속하고,
 * 중간에 끊겨도 다시 요청하면 이미 등록된 사람은 건너뛰어 이어진다.
 * 회원은 있지만 초대를 받지 못한 사람은 INVITATION_FAILED로 알려 재발송하게 한다.
 */
@Service
public class MemberRegistrationService {

    private static final Logger log = LoggerFactory.getLogger(MemberRegistrationService.class);

    static final String ALL_FINAL_PASS = "ALL_FINAL_PASS";
    static final int MAX_AIDS = 500;
    /** 이 시간이 지나면 새 사람을 시작하지 않는다. 한 명(메일 최대 20초)을 더 처리해도 요청 제한 시간 안에 응답하기 위한 값이다. */
    static final Duration TIME_BUDGET = Duration.ofSeconds(80);

    private static final Set<String> DUPLICATED = Set.of("STUDENT_ID_ALREADY_EXISTS", "EMAIL_ALREADY_EXISTS");
    private static final String GENERAL = "GENERAL";
    private static final String NOT_INVITED = "초대 메일을 보내지 못했습니다. 사용자 관리에서 다시 보내주세요.";

    private final MemberRegistrationRepository repository;
    private final ApplicantRepository applicantRepository;
    private final UserRegistrationService userRegistrationService;
    private final Clock clock;

    MemberRegistrationService(MemberRegistrationRepository repository, ApplicantRepository applicantRepository,
            UserRegistrationService userRegistrationService, Clock clock) {
        this.repository = repository;
        this.applicantRepository = applicantRepository;
        this.userRegistrationService = userRegistrationService;
        this.clock = clock;
    }

    public MemberRegistrationResponse register(String rid, MemberRegistrationRequest request,
            AuthenticatedMember actor) {
        // null이면 최종 합격자 전체
        List<String> requested = requestedAids(request);
        Instant deadline = clock.instant().plus(TIME_BUDGET);
        int cohort = repository.requireConfirmedCohort(rid);
        List<String> aids = requested == null ? finalPassAids(rid) : requested;

        List<Item> items = new ArrayList<>();
        for (String aid : aids) {
            items.add(clock.instant().isBefore(deadline) ? registerOne(rid, aid, cohort, actor)
                    : failed(aid, "시간이 오래 걸려 처리하지 못했습니다. 다시 등록해주세요."));
        }
        return MemberRegistrationResponse.of(cohort, items);
    }

    private Item registerOne(String rid, String aid, int cohort, AuthenticatedMember actor) {
        Item item;
        try {
            // 앞사람을 처리하는 동안 바뀌었을 수 있어 한 명씩 다시 읽는다.
            Candidate candidate = repository.find(rid, aid).orElse(null);
            if (candidate == null) {
                return failed(aid, "지원서를 찾을 수 없습니다.");
            }
            if (candidate.created()) {
                return new Item(aid, Status.ALREADY_MEMBER, candidate.userId(), "이미 회원으로 등록했습니다.");
            }
            if (!candidate.confirmed()) {
                return failed(aid, "면접 결과 확정이 해제되었습니다.");
            }
            if (!candidate.finalPass()) {
                return failed(aid, "최종 합격자가 아닙니다.");
            }
            item = createMember(aid, candidate, cohort, actor);
        } catch (ApiException e) {
            throw e;
        } catch (RuntimeException e) {
            log.error("합격자 회원 등록 실패: aid={}, error={}", aid, e.getClass().getSimpleName());
            return failed(aid, "회원으로 등록하지 못했습니다. 잠시 뒤 다시 등록해주세요.");
        }
        if (item.status() != Status.FAILED) {
            record(rid, item, cohort, actor);
        }
        return item;
    }

    private Item createMember(String aid, Candidate candidate, int cohort, AuthenticatedMember actor) {
        try {
            var result = userRegistrationService.register(new CreateUserRequest(candidate.name(),
                    candidate.studentId(), candidate.email(), GENERAL, cohort), actor);
            return result.invitationEmailSent()
                    ? new Item(aid, Status.CREATED, result.userId(), null)
                    : new Item(aid, Status.INVITATION_FAILED, result.userId(),
                            NOT_INVITED);
        } catch (ApiException e) {
            String code = e.getErrorCode().code();
            if (DUPLICATED.contains(code)) {
                ExistingMember member =
                        repository.findExisting(candidate.studentId(), candidate.email()).orElse(null);
                return member != null && member.needsInvitation()
                        ? new Item(aid, Status.INVITATION_FAILED, member.userId(), NOT_INVITED)
                        : new Item(aid, Status.ALREADY_MEMBER, member == null ? null : member.userId(),
                                "같은 학번 또는 이메일의 회원이 이미 있습니다.");
            }
            if (CommonErrorCode.VALIDATION_FAILED.code().equals(code)) {
                return failed(aid, "지원서의 이름 · 학번 · 이메일을 확인해주세요.");
            }
            throw e;
        }
    }

    /** 회원은 이미 만들어졌으므로 기록에 실패해도 결과는 그대로 알린다. 다시 요청하면 그때 기록된다. */
    private void record(String rid, Item item, int cohort, AuthenticatedMember actor) {
        String history = switch (item.status()) {
            case CREATED -> cohort + "기 일반 회원, 초대 메일 발송 완료";
            case INVITATION_FAILED -> cohort + "기 일반 회원, 초대 메일 발송 실패";
            default -> "같은 학번이나 이메일의 회원이 이미 있음";
        };
        try {
            repository.record(rid, item, history, actor, clock.instant());
        } catch (RuntimeException e) {
            log.error("회원 등록 결과 기록 실패: aid={}, userId={}, error={}", item.aid(), item.userId(),
                    e.getClass().getSimpleName());
        }
    }

    private List<String> finalPassAids(String rid) {
        return applicantRepository.findActive(rid).stream()
                .filter(applicant -> applicant.stages().values().stream()
                        .allMatch(stage -> stage.result() == StageResult.PASS))
                .sorted(Comparator.comparing(ApplicantSummary::submittedAt).thenComparing(ApplicantSummary::aid))
                .map(ApplicantSummary::aid)
                .toList();
    }

    private static List<String> requestedAids(MemberRegistrationRequest request) {
        JsonNode aids = request == null ? null : request.aids();
        if (aids != null && aids.isString() && ALL_FINAL_PASS.equals(aids.stringValue())) {
            return null;
        }
        if (aids == null || !aids.isArray() || aids.isEmpty() || aids.size() > MAX_AIDS) {
            throw invalid();
        }
        Set<String> unique = new LinkedHashSet<>();
        for (JsonNode aid : aids) {
            if (!aid.isString() || aid.stringValue().isBlank()) {
                throw invalid();
            }
            unique.add(aid.stringValue());
        }
        return List.copyOf(unique);
    }

    private static Item failed(String aid, String reason) {
        return new Item(aid, Status.FAILED, null, reason);
    }

    private static ApiException invalid() {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, "등록할 지원자를 1~" + MAX_AIDS + "명 선택해주세요.");
    }
}
