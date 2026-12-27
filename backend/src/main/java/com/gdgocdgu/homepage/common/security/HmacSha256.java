package com.gdgocdgu.homepage.common.security;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** 서버 비밀 키로 HMAC-SHA256 값을 계산한다. */
public final class HmacSha256 {

    private static final String ALGORITHM = "HmacSHA256";
    private static final int MIN_SECRET_BYTES = 32;

    private final String secretName;
    private final SecretKeySpec secretKey;

    public HmacSha256(String secretName, String secret) {
        this.secretName = secretName;
        this.secretKey = secret.isBlank() ? null : createKey(secret);
    }

    public String digest(String value) {
        if (secretKey == null) {
            throw new IllegalStateException(secretName + "이 설정되지 않았습니다.");
        }
        try {
            // Mac은 스레드 안전하지 않아 호출마다 생성한다.
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(secretKey);
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("중복 방지 키를 만들 수 없습니다.", e);
        }
    }

    private SecretKeySpec createKey(String secret) {
        byte[] key;
        try {
            key = Base64.getDecoder().decode(secret);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(secretName + "은 Base64 문자열이어야 합니다.");
        }
        if (key.length < MIN_SECRET_BYTES) {
            throw new IllegalArgumentException(secretName + "은 디코딩 후 최소 32바이트여야 합니다.");
        }
        return new SecretKeySpec(key, ALGORITHM);
    }
}
