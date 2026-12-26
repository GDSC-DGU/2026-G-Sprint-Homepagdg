package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 사용자 관리 API. */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

    private final UserRegistrationService service;
    private final InvitationService invitations;

    public AdminUserController(UserRegistrationService service, InvitationService invitations) {
        this.service = service;
        this.invitations = invitations;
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
