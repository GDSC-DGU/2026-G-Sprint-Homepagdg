package com.gdgocdgu.homepage.recruit.applicant;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * 검사를 마친 면접 일정.
 *
 * @param location       정하지 않았으면 null
 * @param interviewerIds 겹치지 않는 면접관 userId. 1명 이상
 */
record InterviewSchedule(Instant startAt, int durationMin, String location, List<String> interviewerIds) {

    Instant endAt() {
        return startAt.plus(Duration.ofMinutes(durationMin));
    }

    /** 한쪽이 끝나는 시각에 다른 쪽이 시작하는 것은 겹침이 아니다. */
    boolean overlaps(Instant otherStart, Instant otherEnd) {
        return startAt.isBefore(otherEnd) && otherStart.isBefore(endAt());
    }
}
