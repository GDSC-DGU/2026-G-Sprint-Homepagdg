package com.gdgocdgu.homepage.recruit.applicant;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.recruit.ApplicationForm;
import com.gdgocdgu.homepage.recruit.QuestionType;
import com.gdgocdgu.homepage.recruit.SubmittedAnswer;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/** API-RCT-016 응답. 운영진 검토용이라 지원자 개인정보를 원본 그대로 담는다. */
public record ApplicationDetailResponse(
        String aid,
        String rid,
        ApplicationRecord.Applicant applicant,
        String track,
        String submittedAt,
        List<Answer> answers,
        Scoring scoring,
        Stages stages,
        List<Review> reviews,
        List<History> history,
        Map<Stage, StageLock> locks,
        boolean registered) {

    /** 제출한 폼 버전의 문항과 답변. 답하지 않은 문항은 value가 null이고, 복수 선택은 values에 담는다. */
    public record Answer(
            String questionId,
            String title,
            QuestionType type,
            String value,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<String> values) {
    }

    /** 채점 전 · 실패면 점수와 모델, 채점 시각이 null이고 items는 빈 배열이다. */
    public record Scoring(
            String status,
            Integer criteriaVersion,
            Double totalScore,
            List<ApplicationRecord.ScoreItem> items,
            String model,
            String scoredAt,
            String error,
            boolean instructionIgnored) {
    }

    /** 명세의 키가 전형 이름(대문자)이다. */
    public record Stages(StageState DOCUMENT, InterviewStage INTERVIEW) {
    }

    public record InterviewStage(
            StageResult result,
            boolean resultFixed,
            String mailStatus,
            String interviewAt,
            Integer durationMin,
            String location,
            List<String> interviewers) {
    }

    public record Review(String reviewerId, String reviewerName, String memo, Integer manualScore, String updatedAt) {
    }

    public record History(String action, String before, String after, String actorName, String at) {
    }

    static ApplicationDetailResponse of(ApplicationRecord application, ApplicationForm form,
            Map<Stage, StageLock> locks) {
        ApplicationRecord.Scoring scoring = application.scoring();
        return new ApplicationDetailResponse(
                application.aid(),
                application.rid(),
                application.applicant(),
                application.track(),
                KstTime.format(application.submittedAt()),
                answers(application, form),
                new Scoring(scoring.status(), scoring.criteriaVersion(), scoring.totalScore(), scoring.items(),
                        scoring.model(), KstTime.format(scoring.scoredAt()), scoring.error(),
                        scoring.instructionIgnored()),
                new Stages(application.stages().get(Stage.DOCUMENT), interviewStage(application)),
                application.reviews().stream()
                        .map(review -> new Review(review.reviewerId(), review.reviewerName(), review.memo(),
                                review.manualScore(), KstTime.format(review.updatedAt())))
                        .toList(),
                application.history().stream()
                        .map(entry -> new History(entry.action(), entry.before(), entry.after(), entry.actorName(),
                                KstTime.format(entry.at())))
                        .toList(),
                locks,
                application.registered());
    }

    /** 폼 문항 순서대로, 지원자의 트랙에 보인 문항만 담는다. */
    private static List<Answer> answers(ApplicationRecord application, ApplicationForm form) {
        Map<String, SubmittedAnswer> submitted = application.answers().stream()
                .collect(Collectors.toMap(SubmittedAnswer::questionId, Function.identity(), (first, second) -> first));
        return form.questions().stream()
                .filter(question -> question.trackOnly().isEmpty()
                        || question.trackOnly().contains(application.track()))
                .map(question -> {
                    SubmittedAnswer answer = submitted.get(question.questionId());
                    return new Answer(question.questionId(), question.title(), question.type(),
                            answer == null ? null : answer.value(), answer == null ? null : answer.values());
                })
                .toList();
    }

    private static InterviewStage interviewStage(ApplicationRecord application) {
        StageState state = application.stages().get(Stage.INTERVIEW);
        ApplicationRecord.Interview interview = application.interview();
        if (interview == null) {
            return new InterviewStage(state.result(), state.resultFixed(), state.mailStatus(), null, null, null,
                    List.of());
        }
        return new InterviewStage(state.result(), state.resultFixed(), state.mailStatus(),
                KstTime.format(interview.startAt()), interview.durationMin(), interview.location(),
                interview.interviewerIds());
    }
}
