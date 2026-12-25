package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.LocalDate;
import java.util.List;

/**
 * API-BRD-002 응답 data.
 *
 * @param isAdminPost 관리자 페이지에서 쓴 글인지
 * @param isMine      지금 로그인한 회원이 쓴 글인지. 운영진 글은 항상 false
 * @param attachments 첨부 업로드(BRD-009) 전이라 항상 빈 배열
 */
public record PostDetailResponse(
        String postId,
        Board board,
        PostCategory category,
        String title,
        String content,
        String authorName,
        boolean isAdminPost,
        boolean isMine,
        RecruitStatus recruitStatus,
        LocalDate startDate,
        LocalDate endDate,
        List<TeamPart> parts,
        Integer headcount,
        String contactUrl,
        long viewCount,
        long commentCount,
        boolean isEdited,
        String createdAt,
        List<AttachmentResponse> attachments) {

    public record AttachmentResponse(String fileId, String fileName, long size) {
    }

    static PostDetailResponse of(Post post, long viewCount, String viewerId, LocalDate today) {
        PostContent content = post.content();
        return new PostDetailResponse(post.postId(), post.board(), content.category(), content.title(), content.body(),
                post.authorName(), post.byAdmin(), post.isWrittenBy(viewerId), post.recruitStatus(today),
                content.startDate(), content.endDate(), content.parts(), content.headcount(), content.contactUrl(),
                viewCount, post.commentCount(), post.edited(), KstTime.format(post.createdAt()), List.of());
    }
}
