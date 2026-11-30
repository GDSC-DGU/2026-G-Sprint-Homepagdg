package com.gdgocdgu.homepage.recruit.scoring;

import com.google.cloud.Timestamp;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

/**
 * 지원서의 {@code scoring}이 PENDING에 들어갈 때 공통으로 쓰는 필드(rct-data-model.md 3-5).
 * RCT-028의 일시 실패 재시도, RCT-031의 멈춘 채점 복구, RCT-014 재채점이 함께 쓴다.
 * attempts · error · criteriaVersion 같은 경로마다 다른 필드는 호출하는 쪽에서 더한다.
 */
public final class ScoringPendingFields {

    private ScoringPendingFields() {
    }

    /** status = PENDING, runId = null(새 runId는 RCT-028이 시작할 때 기록), requestedAt. 바꿀 수 있는 맵이다. */
    public static Map<String, Object> of(Timestamp requestedAt) {
        Map<String, Object> fields = new HashMap<>();
        fields.put("scoring.status", "PENDING");
        fields.put("scoring.runId", null);
        fields.put("scoring.requestedAt", requestedAt);
        return fields;
    }

    /** 채점 결과 필드를 비운다. items는 제출(RCT-005) 때와 같은 빈 배열, 나머지는 null이다. RCT-028 saveDone이 쓰는 필드와 같아야 한다. */
    public static Map<String, Object> clearedResult() {
        Map<String, Object> fields = new HashMap<>();
        fields.put("scoring.items", new ArrayList<>());
        for (String field : new String[] {"totalScore", "model", "promptVersion", "instructionIgnored", "scoredAt"}) {
            fields.put("scoring." + field, null);
        }
        return fields;
    }
}
