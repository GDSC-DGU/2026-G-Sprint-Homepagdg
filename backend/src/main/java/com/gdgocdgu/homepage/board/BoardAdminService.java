package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * 게시판 관리 (API-BRD-011 ~ 017). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다.
 * 운영진은 소식에 글을 쓰고 고치며, 회원 글과 댓글은 삭제만 한다.
 */
@Service
public class BoardAdminService {

    static final String ADMIN_AUTHOR_NAME = "운영진";
    static final int DEFAULT_SIZE = 10;
    static final int MAX_SIZE = 100;
    static final int MAX_DELETE = 100;

    private static final Comparator<Comment> NEWEST_FIRST =
            Comparator.comparing(Comment::createdAt, Comparator.reverseOrder()).thenComparing(Comment::commentId);

    private final PostRepository postRepository;
    private final CommentRepository commentRepository;
    private final PostFileService fileService;
    private final Clock clock;

    public BoardAdminService(PostRepository postRepository, CommentRepository commentRepository,
            PostFileService fileService, Clock clock) {
        this.postRepository = postRepository;
        this.commentRepository = commentRepository;
        this.fileService = fileService;
        this.clock = clock;
    }

    /** API-BRD-011. 최신순. 공지를 위에 고정하지 않는다(고정은 공개 목록만). */
    public AdminPageResponse<AdminPostResponse> listPosts(Board board, PostCategory category, String keyword,
            Integer page, Integer size) {
        if (category != null && !category.belongsTo(board)) {
            throw PostContent.invalid();
        }
        LocalDate today = LocalDate.now(clock);
        List<Post> matched = postRepository.findAllNotDeleted(board).stream()
                .filter(post -> category == null || post.content().category() == category)
                .filter(post -> post.matches(keyword))
                .sorted(PostService.NEWEST_FIRST)
                .toList();
        return AdminPageResponse.of(matched, page(page), size(size), posts -> {
            Map<String, List<AttachmentResponse>> attachments = fileService.attachmentsOf(posts);
            return posts.stream().map(post -> AdminPostResponse.of(post, attachments.get(post.postId()), today)).toList();
        });
    }

    /** API-BRD-012. 최신순. 삭제된 글에 달린 댓글은 뺀다. 검색은 내용 · 작성자 이름. */
    public AdminPageResponse<AdminCommentResponse> listComments(Board board, String keyword, Integer page, Integer size) {
        Map<String, Post> posts = postRepository.findAllNotDeleted(board).stream()
                .collect(Collectors.toMap(Post::postId, Function.identity()));
        List<Comment> matched = commentRepository.findAllNotDeleted(board).stream()
                .filter(comment -> posts.containsKey(comment.postId()))
                .filter(comment -> comment.matches(keyword))
                .sorted(NEWEST_FIRST)
                .toList();
        return AdminPageResponse.of(matched, page(page), size(size),
                comments -> comments.stream()
                        .map(comment -> AdminCommentResponse.of(comment, posts.get(comment.postId()))).toList());
    }

    /** API-BRD-013. 달린 댓글은 글과 함께 보이지 않게 된다. */
    public DeletedCountResponse deletePosts(List<String> postIds, AuthenticatedMember admin) {
        return new DeletedCountResponse(
                postRepository.deleteAll(targets(postIds), admin.userId(), clock.instant()));
    }

    /** API-BRD-014 */
    public DeletedCountResponse deleteComments(List<String> commentIds, AuthenticatedMember admin) {
        return new DeletedCountResponse(
                commentRepository.deleteAll(targets(commentIds), admin.userId(), clock.instant()));
    }

    /** API-BRD-015. 소식에 '운영진' 이름으로 게시한다. 누가 게시했는지는 관리자 화면에서만 보인다. */
    public PostIdResponse createPost(AdminPostRequest request, AuthenticatedMember admin) {
        PostContent content = PostContent.fromAdmin(request);
        Post post = new Post(BoardIds.post(), Board.COMMUNITY, content, admin.userId(), ADMIN_AUTHOR_NAME,
                new Post.AdminLog(admin.name(), null, null), false, 0, 0, false, false, clock.instant());
        postRepository.create(post);
        return new PostIdResponse(post.postId());
    }

    /** API-BRD-016. 회원 글도 읽을 수 있다(댓글에서 원문 보기). 조회수는 올리지 않는다. */
    public AdminPostResponse getPost(String postId) {
        Post post = PostService.readable(postRepository.findById(postId).orElse(null));
        return AdminPostResponse.of(post, fileService.attachmentsOf(post), LocalDate.now(clock));
    }

    /** API-BRD-017. 운영진 글은 어느 운영진이든 고칠 수 있다. 회원 글은 고칠 수 없다. */
    public PostIdResponse updatePost(String postId, AdminPostRequest request, AuthenticatedMember admin) {
        Instant now = clock.instant();
        postRepository.update(postId, post -> {
            if (!PostService.readable(post).byAdmin()) {
                throw new ApiException(BoardErrorCode.MEMBER_POST);
            }
            PostContent content = PostContent.fromAdmin(request);
            return post.rewriteByAdmin(content, admin.name(), now);
        }, admin.userId(), now).orElseThrow(PostService::notFound);
        return new PostIdResponse(postId);
    }

    private static Collection<String> targets(List<String> ids) {
        if (ids == null || ids.isEmpty() || ids.size() > MAX_DELETE || ids.stream().anyMatch(Objects::isNull)) {
            throw PostContent.invalid();
        }
        return ids;
    }

    private static int page(Integer page) {
        if (page != null && page < 0) {
            throw PostContent.invalid();
        }
        return page == null ? 0 : page;
    }

    private static int size(Integer size) {
        if (size != null && (size < 1 || size > MAX_SIZE)) {
            throw PostContent.invalid();
        }
        return size == null ? DEFAULT_SIZE : size;
    }
}
