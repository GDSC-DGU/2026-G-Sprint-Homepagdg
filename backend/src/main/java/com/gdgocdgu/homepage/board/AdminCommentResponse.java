package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.time.KstTime;

/** 관리자 댓글 목록의 한 줄 (BRD-012). */
public record AdminCommentResponse(
        String commentId,
        String postId,
        String postTitle,
        String content,
        String authorName,
        String createdAt) {

    static AdminCommentResponse of(Comment comment, Post post) {
        return new AdminCommentResponse(comment.commentId(), comment.postId(), post.content().title(),
                comment.content(), comment.authorName(), KstTime.format(comment.createdAt()));
    }
}
