package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 결과 메일 템플릿 API. 권한: 운영진(ADMIN). */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin/mail-templates")
public class AdminMailTemplateController {

    private final MailTemplateService templateService;

    public AdminMailTemplateController(MailTemplateService templateService) {
        this.templateService = templateService;
    }

    /** API-RCT-022 메일 템플릿 목록과 사용 가능 변수 */
    @GetMapping
    public ApiResponse<MailTemplateListResponse> list() {
        return ApiResponse.ok(templateService.list());
    }

    /** API-RCT-023 메일 템플릿 저장 (버전 관리) */
    @PutMapping("/{key}")
    public ApiResponse<MailTemplateSaveResponse> save(@PathVariable String key,
            @RequestBody MailTemplateRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(templateService.save(key, request, member.userId()));
    }

    /** API-RCT-034 운영진 본인에게 테스트 발송 */
    @PostMapping("/{key}/test")
    public ApiResponse<TestMailResponse> sendTest(@PathVariable String key,
            @RequestBody(required = false) TestMailRequest request, AuthenticatedMember member) {
        return ApiResponse.ok(templateService.sendTest(key, request, member.userId()));
    }
}
