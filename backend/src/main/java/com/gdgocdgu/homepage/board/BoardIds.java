package com.gdgocdgu.homepage.board;

import java.security.SecureRandom;
import java.util.regex.Pattern;

/** 게시판 문서 ID. 접두어 + 소문자 · 숫자 12자리. */
final class BoardIds {

    private static final String CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";
    private static final int RANDOM_LENGTH = 12;
    private static final Pattern VALID = Pattern.compile("[a-z]+_[0-9a-z]{1,40}");
    private static final SecureRandom RANDOM = new SecureRandom();

    private BoardIds() {
    }

    static String post() {
        return next("post_");
    }

    static String comment() {
        return next("cmt_");
    }

    static String file() {
        return next("file_");
    }

    /**
     * 문서 ID로 쓸 수 있는 글자인지. 주소나 본문으로 받은 ID를 Firestore에 넘기기 전에 본다
     * (빗금이 든 ID나 __이름__은 Firestore가 예외를 던져 500이 된다). 우리가 만든 ID는 항상 맞는다.
     */
    static boolean isValid(String id) {
        return id != null && VALID.matcher(id).matches();
    }

    private static String next(String prefix) {
        StringBuilder id = new StringBuilder(prefix);
        for (int i = 0; i < RANDOM_LENGTH; i++) {
            id.append(CHARS.charAt(RANDOM.nextInt(CHARS.length())));
        }
        return id.toString();
    }
}
