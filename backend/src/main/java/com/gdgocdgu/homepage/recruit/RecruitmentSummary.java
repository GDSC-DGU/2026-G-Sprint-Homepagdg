package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.Instant;
import java.util.List;

/** API-RCT-006 목록의 회차 하나. 필드 이름과 순서는 명세와 같다. 관리자 화면이 수정 창을 채울 수 있게 RCT-008 응답의 필드를 모두 담는다. */
public record RecruitmentSummary(
        String rid,
        int cohort,
        String title,
        String status,
        String applyStartAt,
        String applyEndAt,
        List<String> tracks,
        String noticeMarkdown,
        String applyState,
        long applicationCount) {

    static RecruitmentSummary of(Recruitment recruitment, Instant now, long applicationCount) {
        return new RecruitmentSummary(
                recruitment.rid(),
                recruitment.cohort(),
                recruitment.title(),
                recruitment.status().name(),
                KstTime.format(recruitment.applyStartAt()),
                KstTime.format(recruitment.applyEndAt()),
                recruitment.tracks(),
                recruitment.noticeMarkdown(),
                recruitment.applyState(now).name(),
                applicationCount);
    }
}
