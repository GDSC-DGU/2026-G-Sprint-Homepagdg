package com.gdgocdgu.homepage.board;

import java.time.Instant;

/**
 * 댓글 (Firestore postComments/{commentId}).
 *
 * @param commentId  문서 ID. cmt_ + 무작위 문자열
 * @param board      댓글이 달린 글의 게시판. 관리자 댓글 목록(BRD-012)이 게시판별로 읽을 때 쓴다
 * @param authorName 화면에 보이는 이름. 작성할 때의 이름을 복사해 둔다
 */
public record Comment(
        String commentId,
        String postId,
        Board board,
        String content,
        String authorId,
        String authorName,
        Instant createdAt) {
}
