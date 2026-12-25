package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.util.List;

/** API-BRD-007 응답 data. page는 0부터 센다. */
public record CommentPageResponse(
        List<CommentResponse> comments,
        int page,
        int size,
        long totalElements,
        int totalPages) {

    /** @param isPostAuthor 글쓴이가 단 댓글인지 */
    public record CommentResponse(
            String commentId,
            String content,
            String authorName,
            boolean isPostAuthor,
            String createdAt) {
    }

    static CommentPageResponse of(Post post, List<Comment> sorted, int page, int size) {
        List<CommentResponse> comments = sorted.stream()
                .skip((long) page * size)
                .limit(size)
                .map(comment -> new CommentResponse(comment.commentId(), comment.content(), comment.authorName(),
                        post.isWrittenBy(comment.authorId()), KstTime.format(comment.createdAt())))
                .toList();
        return new CommentPageResponse(comments, page, size, sorted.size(), (sorted.size() + size - 1) / size);
    }
}
