package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.common.security.HmacSha256;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 중복 지원 방지 키의 문서 ID를 만든다 (rct-data-model.md 3-4).
 * 학번은 경우의 수가 적어 단순 해시는 되돌리기 쉬우므로 서버 비밀 키로 HMAC-SHA256을 쓴다.
 * 비밀 키를 바꾸면 기존 키와 맞지 않아 중복 검사가 깨지므로 모집 중에는 바꾸지 않는다.
 */
@Component
public class ApplicationKeyGenerator {

    private final HmacSha256 hmac;

    ApplicationKeyGenerator(@Value("${RECRUIT_KEY_HMAC_SECRET:}") String secret) {
        // 비어 있어도 서버는 시작한다. 이 키를 쓰는 지원 API만 실패한다.
        this.hmac = new HmacSha256("RECRUIT_KEY_HMAC_SECRET", secret);
    }

    /** @param normalizedStudentId 정규화된 학번. 예외 메시지와 로그에 넣지 않는다. */
    public String studentIdKey(String normalizedStudentId) {
        return "sid_" + hmac.digest(normalizedStudentId);
    }

    /** @param normalizedEmail 정규화된 이메일. 예외 메시지와 로그에 넣지 않는다. */
    public String emailKey(String normalizedEmail) {
        return "email_" + hmac.digest(normalizedEmail);
    }
}
