package com.gdgocdgu.homepage.board;

import java.util.List;

/** API-BRD-013 요청 본문. */
public record DeletePostsRequest(List<String> postIds) {
}
