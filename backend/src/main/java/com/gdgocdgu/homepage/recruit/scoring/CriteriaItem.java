package com.gdgocdgu.homepage.recruit.scoring;

import java.util.List;

/**
 * 평가 기준 항목. 저장(API-RCT-013)과 채점(API-RCT-028)이 함께 쓴다.
 * 필드 이름은 AI /grading 요청과 같다(rct-data-model.md 3-3). {@code weight}는 정수 가중치(항목 가중치의 합 100).
 */
public record CriteriaItem(String itemId, String name, List<String> questionIds, String guide, int weight) {
}
