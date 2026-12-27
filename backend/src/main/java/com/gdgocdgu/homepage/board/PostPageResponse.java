package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.LocalDate;
import java.util.List;

/**
 * API-BRD-001 응답 data. page는 0부터 센다.
 *
 * @param pinned        위에 고정할 공지. 소식의 전체 탭이 아니면 빈 배열
 * @param totalElements 조건에 맞는 글 수. 고정 공지는 세지 않는다
 * @param counts        거르기 전 게시판 전체의 글 수
 */
public record PostPageResponse(
        List<PostSummaryResponse> pinned,
        List<PostSummaryResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        Counts counts) {

    /** @param recruiting 모집 중인 글. 소식은 0 */
    public record Counts(long total, long recruiting) {
    }

    /** 목록 한 줄. 모집 칸은 소식에서는 null 또는 빈 배열이다. */
    public record PostSummaryResponse(
            String postId,
            PostCategory category,
            String title,
            String content,
            String authorName,
            RecruitStatus recruitStatus,
            LocalDate startDate,
            LocalDate endDate,
            List<TeamPart> parts,
            Integer headcount,
            String createdAt,
            long viewCount,
            long commentCount,
            boolean isEdited) {

        static PostSummaryResponse of(Post post, LocalDate today) {
            PostContent content = post.content();
            return new PostSummaryResponse(post.postId(), content.category(), content.title(), content.body(),
                    post.authorName(), post.recruitStatus(today), content.startDate(), content.endDate(),
                    content.parts(), content.headcount(), KstTime.format(post.createdAt()), post.viewCount(),
                    post.commentCount(), post.edited());
        }
    }

    static PostPageResponse of(List<Post> pinned, List<Post> matched, int page, int size,
            long total, long recruiting, LocalDate today) {
        return new PostPageResponse(
                pinned.stream().map(post -> PostSummaryResponse.of(post, today)).toList(),
                matched.stream().skip((long) page * size).limit(size)
                        .map(post -> PostSummaryResponse.of(post, today)).toList(),
                page, size, matched.size(), (matched.size() + size - 1) / size, new Counts(total, recruiting));
    }
}
