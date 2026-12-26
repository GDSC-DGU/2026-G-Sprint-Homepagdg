package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.recruit.Pagination;
import java.util.List;

/** API-RCT-015 응답. summary와 lock은 고른 전형의 값이고, summary는 필터 · 검색과 상관없이 전형 전체를 센다. */
public record ApplicantListResponse(List<Row> applications, Pagination pagination, Summary summary, StageLock lock) {

    /** 학번은 가려서 준다. 원본은 상세(RCT-016)에만 있다. */
    public record Row(
            String aid,
            String name,
            String maskedStudentId,
            String major,
            String track,
            String submittedAt,
            Double aiScore,
            String scoringStatus,
            Stage stage,
            StageResult result,
            boolean resultFixed,
            String interviewAt,
            String mailStatus,
            boolean registered) {

        static Row of(ApplicantSummary applicant, Stage stage) {
            StageState state = applicant.stages().get(stage);
            return new Row(applicant.aid(), applicant.name(), maskStudentId(applicant.studentId()), applicant.major(),
                    applicant.track(), KstTime.format(applicant.submittedAt()), applicant.aiScore(),
                    applicant.scoringStatus(), stage, state.result(), state.resultFixed(),
                    KstTime.format(applicant.interviewAt()), state.mailStatus(), applicant.registered());
        }

        /** 앞 4자리와 뒤 2자리만 남긴다. 6자리 이하의 잘못된 값은 모두 가린다. */
        static String maskStudentId(String studentId) {
            if (studentId == null) {
                return null;
            }
            int length = studentId.length();
            if (length <= 6) {
                return "*".repeat(length);
            }
            return studentId.substring(0, 4) + "*".repeat(length - 6) + studentId.substring(length - 2);
        }
    }

    public record Summary(int total, int pass, int fail, int pending) {

        static Summary of(List<ApplicantSummary> applicants, Stage stage) {
            return new Summary(applicants.size(), count(applicants, stage, StageResult.PASS),
                    count(applicants, stage, StageResult.FAIL), count(applicants, stage, StageResult.PENDING));
        }

        private static int count(List<ApplicantSummary> applicants, Stage stage, StageResult result) {
            return (int) applicants.stream()
                    .filter(applicant -> applicant.stages().get(stage).result() == result)
                    .count();
        }
    }
}
