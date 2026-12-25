package com.gdgocdgu.homepage.board;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.function.UnaryOperator;

/** 게시글 저장소. service는 이 인터페이스만 안다. */
public interface PostRepository {

    /**
     * 게시판의 삭제되지 않은 글 전부. 순서는 보장하지 않는다.
     * 동아리 게시판은 많아야 수백 건이라 전부 읽고, 검색 · 거르기 · 정렬 · 페이지는 service가 한다
     * (Firestore에 부분 문자열 검색이 없음. 프로젝트 목록과 같은 방식).
     */
    List<Post> findAllNotDeleted(Board board);

    /** 삭제된 글도 찾는다. 보여 줄지는 service가 판단한다. */
    Optional<Post> findById(String postId);

    /**
     * 글을 저장하고 첨부파일을 이 글에 연결한다(한 트랜잭션).
     *
     * @throws com.gdgocdgu.homepage.common.error.ApiException 붙일 수 없는 파일이면 INVALID_ATTACHMENT. 글도 저장하지 않는다
     */
    void create(Post post);

    /**
     * 저장된 글을 읽어 change가 돌려준 글로 바꾼다. 읽기와 쓰기가 한 트랜잭션이라, 그 사이 다른 수정 · 삭제가 끼면 change를 다시 부른다.
     * change가 던진 예외는 그대로 나가고 아무것도 저장하지 않는다. 조회수와 댓글 수는 여기서 바꾸지 않는다.
     * 첨부 목록이 바뀌면 파일의 연결도 함께 바꾼다. 삭제한 글의 파일은 모두 떼어 낸다.
     *
     * @return 글이 없으면 비어 있다(change를 부르지 않음)
     */
    Optional<Post> update(String postId, UnaryOperator<Post> change, String actorId, Instant now);

    void increaseViewCount(String postId);

    /**
     * 글들을 한꺼번에 삭제 상태로 바꾼다(한 트랜잭션). 첨부파일도 떼어 낸다. 없거나 이미 삭제된 ID는 건너뛴다.
     *
     * @return 이번에 삭제한 글 수
     */
    int deleteAll(Collection<String> postIds, String actorId, Instant now);
}
