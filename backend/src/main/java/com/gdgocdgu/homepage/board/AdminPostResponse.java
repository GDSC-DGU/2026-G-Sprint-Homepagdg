package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.board.PostDetailResponse.AttachmentResponse;
import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.LocalDate;
import java.util.List;

/**
 * 관리자 화면의 글 하나. 목록(BRD-011)의 한 줄과 단건(BRD-016)이 같다: 목록에서 연 자세히 판이 다시 부르지 않는다.
 *
 * @param createdBy   게시한 운영진의 이름. 운영진 글만, 회원 글은 null
 * @param updatedBy   마지막으로 고친 운영진의 이름. 운영진 글을 고친 적이 있을 때만
 * @param updatedAt   마지막으로 고친 시각. updatedBy와 같을 때만
 * @param attachments 첨부 업로드(BRD-009) 전이라 항상 빈 배열
 */
public record AdminPostResponse(
        String postId,
        Board board,
        PostCategory category,
        String title,
        String content,
        String authorName,
        boolean isAdminPost,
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
        String createdBy,
        String updatedAt,
        String updatedBy,
        List<AttachmentResponse> attachments) {

    static AdminPostResponse of(Post post, LocalDate today) {
        PostContent content = post.content();
        Post.AdminLog log = post.byAdmin() ? post.adminLog() : new Post.AdminLog(null, null, null);
        return new AdminPostResponse(post.postId(), post.board(), content.category(), content.title(), content.body(),
                post.authorName(), post.byAdmin(), post.recruitStatus(today), content.startDate(), content.endDate(),
                content.parts(), content.headcount(), content.contactUrl(), post.viewCount(), post.commentCount(),
                post.edited(), KstTime.format(post.createdAt()), log.createdByName(), KstTime.format(log.updatedAt()),
                log.updatedByName(), List.of());
    }
}
