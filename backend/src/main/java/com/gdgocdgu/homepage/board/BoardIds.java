package com.gdgocdgu.homepage.board;

import java.security.SecureRandom;

/** 게시판 문서 ID. 접두어 + 소문자 · 숫자 12자리. */
final class BoardIds {

    private static final String CHARS = "0123456789abcdefghijklmnopqrstuvwxyz";
    private static final int RANDOM_LENGTH = 12;
    private static final SecureRandom RANDOM = new SecureRandom();

    private BoardIds() {
    }

    static String post() {
        return next("post_");
    }

    static String comment() {
        return next("cmt_");
    }

    private static String next(String prefix) {
        StringBuilder id = new StringBuilder(prefix);
        for (int i = 0; i < RANDOM_LENGTH; i++) {
            id.append(CHARS.charAt(RANDOM.nextInt(CHARS.length())));
        }
        return id.toString();
    }
}
