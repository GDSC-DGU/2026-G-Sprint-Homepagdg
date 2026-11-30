package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import java.util.List;

/** API-RCT-012 응답. 항목은 저장된 순서 그대로이고 필드 이름은 AI /grading 요청과 같다. */
public record CriteriaResponse(int version, List<CriteriaItem> items) {
}
