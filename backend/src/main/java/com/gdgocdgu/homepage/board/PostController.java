package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import java.util.Optional;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 게시글 · 댓글 API. 권한: 읽기는 공개, 쓰기는 회원(AuthenticatedMember 인자가 401을 처리). */
@RestController
@RequestMapping("/api/v1/posts")
public class PostController {

    private final PostService postService;
    private final CommentService commentService;

    public PostController(PostService postService, CommentService commentService) {
        this.postService = postService;
        this.commentService = commentService;
    }

    /** API-BRD-001 게시글 목록 · 검색 · 필터. 정해지지 않은 값은 공통 처리기가 400. */
    @GetMapping
    public ApiResponse<PostPageResponse> list(
            @RequestParam Board board,
            @RequestParam(required = false) PostCategory category,
            @RequestParam(required = false) RecruitStatus recruitStatus,
            @RequestParam(required = false) TeamPart part,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) PostSort sort,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ApiResponse.ok(postService.list(
                new PostQuery(board, category, recruitStatus, part, keyword, sort, page, size)));
    }

    /** API-BRD-002 게시글 조회 · 조회수 증가 */
    @GetMapping("/{postId}")
    public ApiResponse<PostDetailResponse> get(@PathVariable String postId, Optional<AuthenticatedMember> viewer) {
        return ApiResponse.ok(postService.get(postId, viewer.map(AuthenticatedMember::userId).orElse(null)));
    }

    /** API-BRD-003 게시글 작성 */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<PostIdResponse> create(AuthenticatedMember member, @RequestBody PostRequest request) {
        return ApiResponse.ok(postService.create(request, member));
    }

    /** API-BRD-004 게시글 수정 */
    @PutMapping("/{postId}")
    public ApiResponse<PostIdResponse> update(AuthenticatedMember member, @PathVariable String postId,
            @RequestBody PostRequest request) {
        return ApiResponse.ok(postService.update(postId, request, member));
    }

    /** API-BRD-005 게시글 삭제 (작성자) */
    @DeleteMapping("/{postId}")
    public ApiResponse<Void> delete(AuthenticatedMember member, @PathVariable String postId) {
        postService.delete(postId, member);
        return ApiResponse.ok(null);
    }

    /** API-BRD-007 댓글 목록 조회 */
    @GetMapping("/{postId}/comments")
    public ApiResponse<CommentPageResponse> listComments(@PathVariable String postId,
            @RequestParam(required = false) Integer page) {
        return ApiResponse.ok(commentService.list(postId, page));
    }

    /** API-BRD-008 댓글 작성 */
    @PostMapping("/{postId}/comments")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<CommentIdResponse> createComment(AuthenticatedMember member, @PathVariable String postId,
            @RequestBody CommentRequest request) {
        return ApiResponse.ok(commentService.create(postId, request, member));
    }
}
