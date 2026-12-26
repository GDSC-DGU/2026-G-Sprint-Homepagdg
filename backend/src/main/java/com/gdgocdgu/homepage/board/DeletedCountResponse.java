package com.gdgocdgu.homepage.board;

/** API-BRD-013 · 014 응답 data. 이번에 삭제한 개수(없거나 이미 삭제된 것은 세지 않음). */
public record DeletedCountResponse(int deletedCount) {
}
