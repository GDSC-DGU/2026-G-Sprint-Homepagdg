package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.FormDraftRequest.Question;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * API-RCT-010 문항 검사와 다듬기. 글자 수 · 선택지 한도는 관리자 화면(frontend rounds.ts)과 같다.
 * 앞뒤 공백을 지우고, 선택형이 아닌 문항의 options와 선택형의 maxLength는 비운다.
 */
final class FormDraftValidator {

    private static final int QUESTIONS_MAX = 50;
    private static final int QUESTION_ID_MAX_LENGTH = 100;
    private static final int TITLE_MAX_LENGTH = 200;
    private static final int DESCRIPTION_MAX_LENGTH = 500;
    private static final int OPTIONS_MIN = 2;
    private static final int OPTIONS_MAX = 10;
    private static final int OPTION_MAX_LENGTH = 50;

    private FormDraftValidator() {
    }

    static ApiException invalid() {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, "문항 설정이 올바르지 않습니다.");
    }

    /** 만들다 만 초안도 저장할 수 있게 빈 목록은 받는다. 게시(RCT-011)는 평가 기준이 쓰는 문항이 있어야 하므로 막힌다. */
    static List<FormQuestion> validate(FormDraftRequest request) {
        if (request == null || request.questions() == null || request.questions().size() > QUESTIONS_MAX) {
            throw invalid();
        }
        Set<String> ids = new HashSet<>();
        List<FormQuestion> questions = new ArrayList<>();
        for (Question raw : request.questions()) {
            if (raw == null || raw.required() == null) {
                throw invalid();
            }
            FormQuestion question = toQuestion(raw);
            if (!ids.add(question.questionId())) {
                throw invalid();
            }
            questions.add(question);
        }
        return questions;
    }

    /** 트랙 전용 문항은 회차에 있는 트랙만 가리킬 수 있다. */
    static void checkTracks(List<FormQuestion> questions, List<String> tracks) {
        for (FormQuestion question : questions) {
            if (!tracks.containsAll(question.trackOnly())) {
                throw invalid();
            }
        }
    }

    private static FormQuestion toQuestion(Question raw) {
        QuestionType type = type(raw.type());
        boolean choice = type == QuestionType.SINGLE_CHOICE || type == QuestionType.MULTI_CHOICE;
        String description = raw.description() == null ? "" : raw.description().strip();
        if (length(description) > DESCRIPTION_MAX_LENGTH) {
            throw invalid();
        }
        return new FormQuestion(
                text(raw.questionId(), QUESTION_ID_MAX_LENGTH),
                type,
                text(raw.title(), TITLE_MAX_LENGTH),
                description.isEmpty() ? null : description,
                raw.required(),
                choice ? null : maxLength(type, raw.maxLength()),
                choice ? options(raw.options()) : List.of(),
                distinctTexts(raw.trackOnly() == null ? List.of() : raw.trackOnly(), Integer.MAX_VALUE));
    }

    private static QuestionType type(String value) {
        for (QuestionType type : QuestionType.values()) {
            if (type.name().equals(value)) {
                return type;
            }
        }
        throw invalid();
    }

    /** 보내지 않으면 타입별 상한을 저장해, 조회(RCT-002)와 제출 검증(RCT-005)이 같은 값을 보게 한다. */
    private static int maxLength(QuestionType type, Integer value) {
        int cap = type.maxLengthCap();
        if (value == null) {
            return cap;
        }
        if (value < 1 || value > cap) {
            throw invalid();
        }
        return value;
    }

    private static List<String> options(List<String> values) {
        if (values == null || values.size() < OPTIONS_MIN || values.size() > OPTIONS_MAX) {
            throw invalid();
        }
        return distinctTexts(values, OPTION_MAX_LENGTH);
    }

    private static List<String> distinctTexts(List<String> values, int maxLength) {
        List<String> texts = values.stream().map(value -> text(value, maxLength)).toList();
        if (new HashSet<>(texts).size() != texts.size()) {
            throw invalid();
        }
        return texts;
    }

    private static String text(String value, int maxLength) {
        String stripped = value == null ? "" : value.strip();
        if (stripped.isEmpty() || length(stripped) > maxLength) {
            throw invalid();
        }
        return stripped;
    }

    private static int length(String value) {
        return value.codePointCount(0, value.length());
    }
}
