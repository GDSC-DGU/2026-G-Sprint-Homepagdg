package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.springframework.stereotype.Service;

/** 댓글 (API-BRD-007 · 008). 회원은 쓰기만 하고 고치거나 지우지 못한다. */
@Service
public class CommentService {

    static final int PAGE_SIZE = 100;
    static final int CONTENT_MAX_BYTES = 500;

    private static final Comparator<Comment> OLDEST_FIRST =
            Comparator.comparing(Comment::createdAt).thenComparing(Comment::commentId);

    private final PostRepository postRepository;
    private final CommentRepository commentRepository;
    private final Clock clock;

    public CommentService(PostRepository postRepository, CommentRepository commentRepository, Clock clock) {
        this.postRepository = postRepository;
        this.commentRepository = commentRepository;
        this.clock = clock;
    }

    /** API-BRD-007. 작성 순서로 100개씩. page는 0부터. */
    public CommentPageResponse list(String postId, Integer page) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0) {
            throw PostContent.invalid();
        }
        Post post = PostService.readable(postRepository.findById(postId).orElse(null));
        List<Comment> comments = commentRepository.findAllNotDeletedByPost(postId).stream()
                .sorted(OLDEST_FIRST)
                .toList();
        return CommentPageResponse.of(post, comments, pageNumber, PAGE_SIZE);
    }

    /** API-BRD-008. 작성자는 로그인한 사람이다. */
    public CommentIdResponse create(String postId, CommentRequest request, AuthenticatedMember author) {
        String content = PostContent.text(request.content(), CONTENT_MAX_BYTES);
        String commentId = BoardIds.comment();
        Instant now = clock.instant();
        commentRepository.create(postId, post -> new Comment(commentId, postId, PostService.readable(post).board(),
                content, author.userId(), author.name(), now));
        return new CommentIdResponse(commentId);
    }
}
