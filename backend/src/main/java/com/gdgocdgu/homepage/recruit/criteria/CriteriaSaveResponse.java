package com.gdgocdgu.homepage.recruit.criteria;

/**
 * API-RCT-013 응답. {@code needsRescore}는 삭제되지 않은 지원서 중 이전 기준 버전을 따르는 것의 수(채점 상태 무관).
 * 저장 뒤 집계가 실패하면 null이다(저장은 성공).
 */
public record CriteriaSaveResponse(int version, Integer needsRescore) {
}
