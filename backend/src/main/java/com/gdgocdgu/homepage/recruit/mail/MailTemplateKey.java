package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.util.Arrays;

/** 결과 메일 종류. 회차와 상관없이 4개로 고정이다. */
public enum MailTemplateKey {
    DOC_PASS,
    DOC_FAIL,
    FINAL_PASS,
    FINAL_FAIL;

    static MailTemplateKey parse(String raw) {
        return Arrays.stream(values()).filter(key -> key.name().equals(raw)).findFirst()
                .orElseThrow(MailTemplateKey::notFound);
    }

    static ApiException notFound() {
        return new ApiException(CommonErrorCode.NOT_FOUND, "템플릿을 찾을 수 없습니다.");
    }
}
