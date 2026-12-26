package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.HttpStatus;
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

    public AdminUserController(UserRegistrationService service) {
        this.service = service;
    }

    /** API-AUTH-010 사용자 등록 및 초대 메일 발송 */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ApiResponse<UserRegistrationService.RegistrationResult> create(@RequestBody CreateUserRequest request,
                                                                        AuthenticatedMember actor) {
        return ApiResponse.ok(service.register(request, actor));
    }
}
