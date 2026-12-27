package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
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

/** 운영진 게시판 관리 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin")
public class AdminBoardController {

    private final BoardAdminService boardAdminService;

    public AdminBoardController(BoardAdminService boardAdminService) {
        this.boardAdminService = boardAdminService;
    }

    /** API-BRD-011 관리자 게시글 목록 */
    @GetMapping("/posts")
    public ApiResponse<AdminPageResponse<AdminPostResponse>> listPosts(
            @RequestParam Board board,
            @RequestParam(required = false) PostCategory category,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ApiResponse.ok(boardAdminService.listPosts(board, category, keyword, page, size));
    }

    /** API-BRD-012 관리자 댓글 목록 */
    @GetMapping("/comments")
    public ApiResponse<AdminPageResponse<AdminCommentResponse>> listComments(
            @RequestParam Board board,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ApiResponse.ok(boardAdminService.listComments(board, keyword, page, size));
    }

    /** API-BRD-013 관리자 게시글 삭제 (행별 · 일괄) */
    @DeleteMapping("/posts")
    public ApiResponse<DeletedCountResponse> deletePosts(@RequestBody DeletePostsRequest request,
            AuthenticatedMember admin) {
        return ApiResponse.ok(boardAdminService.deletePosts(request.postIds(), admin));
    }

    /** API-BRD-014 관리자 댓글 삭제 (행별 · 일괄) */
    @DeleteMapping("/comments")
    public ApiResponse<DeletedCountResponse> deleteComments(@RequestBody DeleteCommentsRequest request,
            AuthenticatedMember admin) {
        return ApiResponse.ok(boardAdminService.deleteComments(request.commentIds(), admin));
    }

    /** API-BRD-015 관리자 게시글 작성 */
    @PostMapping("/posts")
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<PostIdResponse> createPost(@RequestBody AdminPostRequest request, AuthenticatedMember admin) {
        return ApiResponse.ok(boardAdminService.createPost(request, admin));
    }

    /** API-BRD-016 관리자 게시글 단건 조회 */
    @GetMapping("/posts/{postId}")
    public ApiResponse<AdminPostResponse> getPost(@PathVariable String postId) {
        return ApiResponse.ok(boardAdminService.getPost(postId));
    }

    /** API-BRD-017 관리자 게시글 수정 */
    @PutMapping("/posts/{postId}")
    public ApiResponse<PostIdResponse> updatePost(@PathVariable String postId, @RequestBody AdminPostRequest request,
            AuthenticatedMember admin) {
        return ApiResponse.ok(boardAdminService.updatePost(postId, request, admin));
    }
}
