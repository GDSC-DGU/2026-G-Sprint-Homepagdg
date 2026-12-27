package com.gdgocdgu.homepage.recruit;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** 지원폼 문항. 필드 이름과 순서는 API-RCT-002 · 009 응답과 같다. 설명과 글자 수 제한이 없으면 응답에서 뺀다. */
public record FormQuestion(
        String questionId,
        QuestionType type,
        String title,
        @JsonInclude(JsonInclude.Include.NON_NULL) String description,
        boolean required,
        @JsonInclude(JsonInclude.Include.NON_NULL) Integer maxLength,
        List<String> options,
        List<String> trackOnly) {

    public FormQuestion {
        options = options == null ? List.of() : List.copyOf(options);
        trackOnly = trackOnly == null ? List.of() : List.copyOf(trackOnly);
    }
}
