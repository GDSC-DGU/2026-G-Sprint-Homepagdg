package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.recruit.SubmittedAnswer;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** 저장된 지원서 한 건과 그 검토 메모 · 변경 이력 (rct-data-model.md 3-5 ~ 3-7). 상세 조회에만 쓴다. */
public record ApplicationRecord(
        String aid,
        String rid,
        int formVersion,
        Applicant applicant,
        String track,
        Instant submittedAt,
        List<SubmittedAnswer> answers,
        Scoring scoring,
        Map<Stage, StageState> stages,
        Interview interview,
        boolean registered,
        List<Review> reviews,
        List<History> history) {

    public record Applicant(String name, String studentId, String major, String email, String phone) {
    }

    public record Scoring(
            String status,
            Integer criteriaVersion,
            Double totalScore,
            List<ScoreItem> items,
            String model,
            Instant scoredAt,
            String error,
            boolean instructionIgnored) {
    }

    /** 채점 항목 하나. 필드 이름과 순서는 API-RCT-016 응답과 같다. */
    public record ScoreItem(String itemId, String name, int level, int weight, double score, String reason) {
    }

    /** 면접 일정. 정하지 않았으면 지원서의 interview가 null이다. */
    public record Interview(Instant startAt, Integer durationMin, String location, List<String> interviewerIds) {
    }

    public record Review(String reviewerId, String reviewerName, String memo, Integer manualScore, Instant updatedAt) {
    }

    public record History(String action, String before, String after, String actorName, Instant at) {
    }
}
