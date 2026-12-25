package com.gdgocdgu.homepage.board;

import java.time.LocalDate;
import java.util.List;

/**
 * API-BRD-015 · 017 요청 본문. 게시판은 항상 COMMUNITY라 받지 않는다.
 *
 * @param startDate     세션 · 행사만 쓴다. 다른 분류에 보내면 저장하지 않는다
 * @param attachmentIds 최종 첨부 목록. 첨부 업로드(BRD-009) 전이라 비어 있어야 한다
 */
public record AdminPostRequest(
        PostCategory category,
        String title,
        String content,
        LocalDate startDate,
        LocalDate endDate,
        List<String> attachmentIds) {
}
