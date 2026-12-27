package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Base64;
import org.junit.jupiter.api.Test;

class UserIdentityKeyGeneratorTest {

    // 테스트 전용 32바이트 값.
    static final String SECRET = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=";

    @Test
    void 학번과_이메일은_종류가_구분된_해시_키를_생성한다() {
        UserIdentityKeyGenerator generator = new UserIdentityKeyGenerator(SECRET);
        String studentKey = generator.studentIdKey("2099000001");
        String emailKey = generator.emailKey("member@example.com");

        assertThat(studentKey).matches("student_[0-9a-f]{64}")
                .isEqualTo(new UserIdentityKeyGenerator(SECRET).studentIdKey("2099000001"));
        assertThat(emailKey).matches("email_[0-9a-f]{64}")
                .isEqualTo(new UserIdentityKeyGenerator(SECRET).emailKey("member@example.com"));
        assertThat(generator.googleKey("test-sub")).matches("google_[0-9a-f]{64}")
                .isEqualTo(new UserIdentityKeyGenerator(SECRET).googleKey("test-sub"));
        assertThat(generator.studentIdKey("2099000002")).isNotEqualTo(studentKey);
    }

    @Test
    void 다른_비밀값은_다른_문서_ID를_만든다() {
        String otherSecret = Base64.getEncoder().encodeToString(new byte[32]);
        assertThat(new UserIdentityKeyGenerator(otherSecret).emailKey("member@example.com"))
                .isNotEqualTo(new UserIdentityKeyGenerator(SECRET).emailKey("member@example.com"));
    }

    @Test
    void 비밀값_미설정은_키_생성_시_실패한다() {
        UserIdentityKeyGenerator generator = new UserIdentityKeyGenerator("");

        assertThatThrownBy(() -> generator.studentIdKey("2099000001"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("AUTH_IDENTITY_KEY_HMAC_SECRET");
    }

    @Test
    void 잘못된_Base64나_짧은_비밀값은_거절한다() {
        assertThatThrownBy(() -> new UserIdentityKeyGenerator("invalid!"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new UserIdentityKeyGenerator(Base64.getEncoder().encodeToString(new byte[31])))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
