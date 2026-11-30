package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import com.gdgocdgu.homepage.recruit.scoring.GradingLimits;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * 요청 본문(폼과 무관한 부분)을 검사한다. 길이 · 개수 제한은 AI /grading 요청 제한({@link GradingLimits})을 그대로 쓴다.
 * 어떤 항목이 틀렸는지는 응답에 싣지 않는다(입력 값이 섞일 수 있어 명세도 고정 문구 하나).
 */
final class CriteriaValidator {

    static final String MESSAGE = "평가 기준을 확인해주세요.";
    static final int WEIGHT_TOTAL = 100;

    private CriteriaValidator() {
    }

    static List<CriteriaItem> validate(CriteriaRequest request) {
        if (request == null || request.items() == null || !GradingLimits.isValidItemCount(request.items().size())) {
            throw invalid();
        }
        List<CriteriaItem> items = new ArrayList<>();
        Set<String> itemIds = new HashSet<>();
        Set<String> allQuestionIds = new HashSet<>();
        int weightSum = 0;
        for (CriteriaRequest.Item item : request.items()) {
            // 길이 · 개수는 AI 제한(GradingLimits)을 그대로 쓰고, 여기서는 저장에만 필요한 규칙을 더한다.
            if (item == null
                    || !GradingLimits.isValidItem(item.itemId(), item.name(), item.questionIds(), item.guide())
                    || !itemIds.add(item.itemId())
                    || item.weight() == null || item.weight() < 1 || item.weight() > WEIGHT_TOTAL
                    || new HashSet<>(item.questionIds()).size() != item.questionIds().size()) {
                throw invalid();
            }
            weightSum += item.weight();
            allQuestionIds.addAll(item.questionIds());
            items.add(new CriteriaItem(
                    item.itemId(), item.name(), List.copyOf(item.questionIds()), item.guide(), item.weight()));
        }
        // 채점 요청에는 평가 기준이 쓰는 문항 답이 모두 실린다. 합쳐서 AI 한도(answers)를 넘으면 채점이 항상 실패한다.
        if (weightSum != WEIGHT_TOTAL || !GradingLimits.isValidAnswerCount(allQuestionIds.size())) {
            throw invalid();
        }
        return items;
    }

    static ApiException invalid() {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, MESSAGE);
    }
}
