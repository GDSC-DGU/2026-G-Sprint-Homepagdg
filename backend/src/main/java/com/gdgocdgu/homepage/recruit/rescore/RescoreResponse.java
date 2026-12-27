package com.gdgocdgu.homepage.recruit.rescore;

/** API-RCT-014 응답(202). 요청을 받아 PENDING으로 바꿨다는 뜻이고, 채점 결과는 아직 없다. */
public record RescoreResponse(String aid, String scoringStatus, int criteriaVersion) {
}
