package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 사용자 관리 API. */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

    private final UserRegistrationService service;
    private final InvitationService invitations;
    private final UserListService userList;

    public AdminUserController(UserRegistrationService service, InvitationService invitations, UserListService userList) {
        this.service = service;
        this.invitations = invitations;
        this.userList = userList;
    }

    /** API-AUTH-008 사용자 목록 조회 */
    @GetMapping
    public ResponseEntity<ApiResponse<UserListResponse>> list(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            AuthenticatedMember actor) {
        UserListQuery query = UserListQuery.of(role, keyword, page, pageSize);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(userList.list(query, actor)));
    }

    /** API-AUTH-010 사용자 등록 및 초대 메일 발송 */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UserRegistrationService.RegistrationResult> create(@RequestBody CreateUserRequest request,
                                                                        AuthenticatedMember actor) {
        return ApiResponse.ok(service.register(request, actor));
    }

    /** API-AUTH-006 초대 메일 재발송 */
    @PostMapping("/{userId}/invitations")
    public ApiResponse<Void> resendInvitation(@PathVariable String userId, AuthenticatedMember actor) {
        invitations.resend(userId, actor);
        return ApiResponse.ok(null);
    }

    /** API-AUTH-007 Google 계정 연결 해제 및 재연결 초대 */
    @DeleteMapping("/{userId}/google-account")
    public ApiResponse<UnlinkResult> unlinkGoogle(@PathVariable String userId, AuthenticatedMember actor) {
        return ApiResponse.ok(new UnlinkResult(invitations.unlinkGoogle(userId, actor)));
    }

    public record UnlinkResult(boolean invitationEmailSent) {
    }
}
