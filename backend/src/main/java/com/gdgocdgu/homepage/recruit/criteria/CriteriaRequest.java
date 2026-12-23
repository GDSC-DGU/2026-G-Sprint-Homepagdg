package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.common.validation.StrictIntegerDeserializer;
import java.util.List;
import tools.jackson.databind.annotation.JsonDeserialize;

/**
 * API-RCT-013 요청 본문. 값 검사는 {@link CriteriaValidator}가 한 곳에서 하며 실패하면
 * "평가 기준을 확인해주세요." 400으로 나간다. JSON 형식이나 타입이 틀린 요청(예: weight가 소수 · 문자열)은
 * 그 앞에서 막혀 공통 400 메시지로 나간다. 그래서 여기에는 검증 어노테이션을 두지 않는다.
 */
record CriteriaRequest(List<Item> items) {

    record Item(String itemId, String name, List<String> questionIds, String guide,
            @JsonDeserialize(using = StrictIntegerDeserializer.class) Integer weight) {
    }
}
