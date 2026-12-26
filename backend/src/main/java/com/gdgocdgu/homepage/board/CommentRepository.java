package com.gdgocdgu.homepage.board;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.function.Function;

/** 댓글 저장소. service는 이 인터페이스만 안다. */
public interface CommentRepository {

    /** 글에 달린 댓글 중 삭제되지 않은 것 전부. 순서는 보장하지 않는다. */
    List<Comment> findAllNotDeletedByPost(String postId);

    /** 게시판의 삭제되지 않은 댓글 전부. 삭제된 글에 달린 것도 들어 있다. 순서는 보장하지 않는다. */
    List<Comment> findAllNotDeleted(Board board);

    /**
     * 글을 읽어 write가 만든 댓글을 저장하고 글의 댓글 수를 1 올린다(한 트랜잭션).
     * 그 사이 글이 삭제되면 write를 다시 부른다. write가 던진 예외는 그대로 나가고 아무것도 저장하지 않는다.
     *
     * @param write 글을 받아 댓글을 만든다. 글이 없으면 null을 받는다
     */
    Comment create(String postId, Function<Post, Comment> write);

    /**
     * 댓글들을 한꺼번에 삭제 상태로 바꾸고 글의 댓글 수를 그만큼 내린다(한 트랜잭션). 없거나 이미 삭제된 ID는 건너뛴다.
     *
     * @return 이번에 삭제한 댓글 수
     */
    int deleteAll(Collection<String> commentIds, String actorId, Instant now);
}
