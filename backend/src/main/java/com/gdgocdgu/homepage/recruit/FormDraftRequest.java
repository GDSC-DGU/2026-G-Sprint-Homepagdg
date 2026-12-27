package com.gdgocdgu.homepage.recruit;

import java.util.List;

/** API-RCT-010 요청 본문. 값 검사는 {@link FormDraftValidator}가 한다. */
public record FormDraftRequest(List<Question> questions) {

    public record Question(
            String questionId,
            String type,
            String title,
            String description,
            Boolean required,
            Integer maxLength,
            List<String> options,
            List<String> trackOnly) {
    }
}
