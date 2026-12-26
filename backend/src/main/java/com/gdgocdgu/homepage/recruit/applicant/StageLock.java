package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.Instant;

/** 전형 확정 상태. API-RCT-020 응답과 같은 이름을 쓴다. lockedBy는 운영진 이름이고, 확정 전이면 시각과 이름이 null이다. */
public record StageLock(boolean locked, String lockedAt, String lockedBy) {

    static final StageLock UNLOCKED = new StageLock(false, null, null);

    static StageLock lockedBy(String name, Instant at) {
        return new StageLock(true, KstTime.format(at), name);
    }
}
