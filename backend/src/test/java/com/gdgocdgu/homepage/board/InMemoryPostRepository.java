package com.gdgocdgu.homepage.board;

import java.time.Instant;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.UnaryOperator;

/** DB 없이 서비스 규칙을 확인할 때 쓰는 저장소. Firestore 구현과 같은 조건으로 거른다. */
class InMemoryPostRepository implements PostRepository {

    final Map<String, Post> posts = new LinkedHashMap<>();
    boolean viewCountFails;

    InMemoryPostRepository(Post... posts) {
        for (Post post : posts) {
            create(post);
        }
    }

    @Override
    public List<Post> findAllNotDeleted(Board board) {
        return posts.values().stream().filter(post -> post.board() == board && !post.deleted()).toList();
    }

    @Override
    public Optional<Post> findById(String postId) {
        return Optional.ofNullable(posts.get(postId));
    }

    @Override
    public void create(Post post) {
        posts.put(post.postId(), post);
    }

    @Override
    public Optional<Post> update(String postId, UnaryOperator<Post> change, String actorId, Instant now) {
        return Optional.ofNullable(posts.computeIfPresent(postId, (id, post) -> change.apply(post)));
    }

    @Override
    public int deleteAll(Collection<String> postIds, String actorId, Instant now) {
        throw new UnsupportedOperationException("일괄 삭제는 AdminBoardControllerTest가 에뮬레이터로 확인한다");
    }

    @Override
    public void increaseViewCount(String postId) {
        if (viewCountFails) {
            throw new IllegalStateException("Firestore 요청이 실패했습니다.");
        }
    }
}
