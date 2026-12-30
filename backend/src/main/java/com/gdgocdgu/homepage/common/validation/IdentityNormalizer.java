package com.gdgocdgu.homepage.common.validation;

import java.util.Locale;
import java.util.regex.Pattern;

/** 학번과 이메일의 공통 정규화. 형식이 틀리면 null을 반환한다. */
public final class IdentityNormalizer {

    private static final Pattern STUDENT_ID = Pattern.compile("[0-9]{10}");
    private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
    private static final int EMAIL_MAX_LENGTH = 254;

    private IdentityNormalizer() {
    }

    /** 앞뒤 공백을 지운 숫자 10자리. */
    public static String studentId(String raw) {
        String normalized = raw == null ? "" : raw.strip();
        return STUDENT_ID.matcher(normalized).matches() ? normalized : null;
    }

    /** 유효한 학번의 앞 4자리와 뒤 2자리만 표시한다. */
    public static String maskedStudentId(String raw) {
        String id = studentId(raw);
        return id == null ? null : id.substring(0, 4) + "****" + id.substring(8);
    }

    /** 앞 두 글자와 도메인만 표시한다. 아이디가 두 글자 이하면 원문이 드러나므로 모두 가린다. */
    public static String maskedEmail(String raw) {
        String email = email(raw);
        if (email == null) {
            return null;
        }
        int at = email.indexOf('@');
        return (at <= 2 ? "" : email.substring(0, 2)) + "***" + email.substring(at);
    }

    /** 앞뒤 공백을 지우고 소문자로 바꾼 이메일. */
    public static String email(String raw) {
        String normalized = raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
        if (normalized.length() > EMAIL_MAX_LENGTH || !EMAIL.matcher(normalized).matches()) {
            return null;
        }
        return normalized;
    }
}
