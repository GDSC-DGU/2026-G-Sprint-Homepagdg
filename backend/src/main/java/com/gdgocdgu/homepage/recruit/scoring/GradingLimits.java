package com.gdgocdgu.homepage.recruit.scoring;

import com.gdgocdgu.homepage.recruit.scoring.GradingClient.GradingRequest;
import java.util.List;

/**
 * AI 서버가 받는 채점 요청의 크기 제한. <b>ai/app/grading/schemas.py의 Field 제한과 같아야 한다.</b>
 * 어느 쪽을 바꾸면 반드시 다른 쪽도 바꾼다. 넘는 요청은 AI가 422로 거절하고 재시도해도 같으므로,
 * 호출 전에 확인해 FAILED({@code GRADING_INPUT_TOO_LARGE})로 저장한다.
 * 길이는 파이썬 {@code len}과 같게 유니코드 코드 포인트 수로 센다.
 */
public final class GradingLimits {

    static final String ERROR_CODE = "GRADING_INPUT_TOO_LARGE";

    private static final int APPLICATION_ID_MIN = 1;
    private static final int APPLICATION_ID_MAX = 100;
    private static final int ITEMS_MIN = 1;
    private static final int ITEMS_MAX = 20;
    private static final int ANSWERS_MIN = 1;
    private static final int ANSWERS_MAX = 10;

    private static final int ITEM_ID_MIN = 1;
    private static final int ITEM_ID_MAX = 100;
    private static final int ITEM_NAME_MIN = 1;
    private static final int ITEM_NAME_MAX = 100;
    private static final int ITEM_QUESTION_IDS_MIN = 1;
    private static final int ITEM_QUESTION_IDS_MAX = 10;
    private static final int ITEM_GUIDE_MIN = 1;
    private static final int ITEM_GUIDE_MAX = 2000;

    private static final int QUESTION_ID_MIN = 1;
    private static final int QUESTION_ID_MAX = 100;
    private static final int QUESTION_MIN = 1;
    private static final int QUESTION_MAX = 1000;
    private static final int ANSWER_TEXT_MIN = 0;
    private static final int ANSWER_TEXT_MAX = 5000;

    private GradingLimits() {
    }

    /** 평가 기준 항목 수가 AI 제한 안인지. 평가 기준 저장(API-RCT-013)이 같은 제한을 쓴다. */
    public static boolean isValidItemCount(int count) {
        return inRange(count, ITEMS_MIN, ITEMS_MAX);
    }

    /**
     * 평가 기준 항목 하나의 텍스트 · 문항 개수가 AI 제한 안인지. null이거나 공백뿐인 값은 거절한다.
     * 문항 ID 중복 같은 저장 전용 규칙은 호출하는 쪽에서 따로 본다.
     */
    public static boolean isValidItem(String itemId, String name, List<String> questionIds, String guide) {
        if (!isValidText(itemId, ITEM_ID_MIN, ITEM_ID_MAX) || !isValidText(name, ITEM_NAME_MIN, ITEM_NAME_MAX)
                || !isValidText(guide, ITEM_GUIDE_MIN, ITEM_GUIDE_MAX) || questionIds == null
                || !inRange(questionIds.size(), ITEM_QUESTION_IDS_MIN, ITEM_QUESTION_IDS_MAX)) {
            return false;
        }
        return questionIds.stream().allMatch(id -> isValidText(id, QUESTION_ID_MIN, QUESTION_ID_MAX));
    }

    /** 기준들이 쓰는 문항(중복 없이)의 수가 AI 요청의 답안 개수 제한 안인지. */
    public static boolean isValidAnswerCount(int count) {
        return inRange(count, ANSWERS_MIN, ANSWERS_MAX);
    }

    private static boolean isValidText(String value, int min, int max) {
        return value != null && !value.isBlank() && inRange(codePoints(value), min, max);
    }

    private static boolean inRange(int value, int min, int max) {
        return value >= min && value <= max;
    }

    private static int codePoints(String value) {
        return value.codePointCount(0, value.length());
    }

    /** 제한을 넘으면 어떤 제한인지(내용 없이)를 담은 {@link InvalidScoringInputException}을 던진다. */
    static void check(GradingRequest request) {
        text("applicationId", request.applicationId(), APPLICATION_ID_MIN, APPLICATION_ID_MAX);
        count("items", request.items().size(), ITEMS_MIN, ITEMS_MAX);
        count("answers", request.answers().size(), ANSWERS_MIN, ANSWERS_MAX);
        for (GradingRequest.Item item : request.items()) {
            text("items.itemId", item.itemId(), ITEM_ID_MIN, ITEM_ID_MAX);
            text("items.name", item.name(), ITEM_NAME_MIN, ITEM_NAME_MAX);
            count("items.questionIds", item.questionIds().size(), ITEM_QUESTION_IDS_MIN, ITEM_QUESTION_IDS_MAX);
            for (String questionId : item.questionIds()) {
                text("items.questionIds[]", questionId, QUESTION_ID_MIN, QUESTION_ID_MAX);
            }
            text("items.guide", item.guide(), ITEM_GUIDE_MIN, ITEM_GUIDE_MAX);
        }
        for (GradingRequest.Answer answer : request.answers()) {
            text("answers.questionId", answer.questionId(), QUESTION_ID_MIN, QUESTION_ID_MAX);
            text("answers.question", answer.question(), QUESTION_MIN, QUESTION_MAX);
            text("answers.text", answer.text(), ANSWER_TEXT_MIN, ANSWER_TEXT_MAX);
        }
    }

    private static void count(String field, int size, int min, int max) {
        if (!inRange(size, min, max)) {
            throw tooLarge(field, size, min, max);
        }
    }

    private static void text(String field, String value, int min, int max) {
        int length = value == null ? 0 : codePoints(value);
        if (!inRange(length, min, max)) {
            throw tooLarge(field, length, min, max);
        }
    }

    private static InvalidScoringInputException tooLarge(String field, int actual, int min, int max) {
        return new InvalidScoringInputException(
                ERROR_CODE, "limit=" + field + ", actual=" + actual + ", allowed=" + min + ".." + max);
    }
}
