package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import com.gdgocdgu.homepage.common.validation.StrictStringDeserializer;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.annotation.JsonDeserialize;

@RestController
@RequestMapping("/api/v1/auth/invitations")
class InvitationController {

    private final InvitationService service;

    InvitationController(InvitationService service) {
        this.service = service;
    }

    /** API-AUTH-004. 링크 확인은 로그인 없이 가능하며 초대를 사용 처리하지 않는다. */
    @PostMapping("/verify")
    ResponseEntity<ApiResponse<InvitationService.Invitee>> verify(@Valid @RequestBody VerifyRequest request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok(service.verify(request.invitationToken())));
    }

    // 32바이트 토큰을 패딩 없는 Base64url로 인코딩한 값만 허용한다.
    record VerifyRequest(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}")
            @JsonDeserialize(using = StrictStringDeserializer.class) String invitationToken) {
    }
}
