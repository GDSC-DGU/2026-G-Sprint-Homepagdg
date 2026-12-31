package com.gdgocdgu.homepage.recruit.applicant;

/** API-RCT-020 응답. */
public record StageLockResponse(Stage stage, boolean locked, String lockedAt, String lockedBy) {

    static StageLockResponse of(Stage stage, StageLock lock) {
        return new StageLockResponse(stage, lock.locked(), lock.lockedAt(), lock.lockedBy());
    }
}
