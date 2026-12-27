package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.security.HmacSha256;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 학번, 이메일, Google 계정 ID를 원문 대신 HMAC 문서 ID로 식별한다. */
@Component
class UserIdentityKeyGenerator {

    private final HmacSha256 hmac;

    UserIdentityKeyGenerator(@Value("${AUTH_IDENTITY_KEY_HMAC_SECRET:}") String secret) {
        this.hmac = new HmacSha256("AUTH_IDENTITY_KEY_HMAC_SECRET", secret);
    }

    String studentIdKey(String normalizedStudentId) {
        return "student_" + hmac.digest(normalizedStudentId);
    }

    String emailKey(String normalizedEmail) {
        return "email_" + hmac.digest(normalizedEmail);
    }

    String googleKey(String subject) {
        return "google_" + hmac.digest(subject);
    }
}
