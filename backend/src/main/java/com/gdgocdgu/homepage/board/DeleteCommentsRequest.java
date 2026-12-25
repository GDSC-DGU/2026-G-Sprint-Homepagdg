package com.gdgocdgu.homepage.board;

import java.util.List;

/** API-BRD-014 요청 본문. */
public record DeleteCommentsRequest(List<String> commentIds) {
}
