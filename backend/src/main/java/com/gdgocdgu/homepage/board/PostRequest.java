package com.gdgocdgu.homepage.board;

import java.time.LocalDate;
import java.util.List;

/**
 * API-BRD-003 · 004 요청 본문.
 *
 * @param board         등록할 때만 쓴다. 수정에서는 무시한다(게시판은 바꿀 수 없음)
 * @param attachmentIds 최종 첨부 목록. 첨부 업로드(BRD-009) 전이라 비어 있어야 한다
 * @param recruitStatus 수정할 때만 쓴다(TEAMS). null이면 그대로 둔다
 */
public record PostRequest(
        Board board,
        PostCategory category,
        String title,
        String content,
        LocalDate startDate,
        LocalDate endDate,
        List<TeamPart> parts,
        Integer headcount,
        String contactUrl,
        List<String> attachmentIds,
        RecruitStatus recruitStatus) {
}
