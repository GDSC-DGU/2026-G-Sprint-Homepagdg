package com.gdgocdgu.homepage.board;

/** API-BRD-010 응답 data. expiresAt이 지나면 다시 발급받는다. */
public record FileDownloadResponse(String downloadUrl, String expiresAt) {
}
