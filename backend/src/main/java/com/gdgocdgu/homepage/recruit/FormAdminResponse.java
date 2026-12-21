package com.gdgocdgu.homepage.recruit;

import java.util.List;

/**
 * API-RCT-009 응답 data. 필드 이름과 순서는 명세와 같다.
 *
 * @param publishedVersion 지원자에게 보이는 버전. 게시 전이면 null
 * @param updatedBy        마지막으로 저장한 운영진의 이름(저장 당시)
 */
public record FormAdminResponse(
        int version,
        String status,
        Integer publishedVersion,
        List<FormQuestion> questions,
        String updatedBy,
        String updatedAt) {
}
