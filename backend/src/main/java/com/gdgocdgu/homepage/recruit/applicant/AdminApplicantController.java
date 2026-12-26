package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AdminOnly;
import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 운영진 지원자 조회 API. 권한: 운영진(ADMIN). 개인정보가 브라우저 캐시에 남지 않게 no-store로 응답한다. */
@AdminOnly
@RestController
@RequestMapping("/api/v1/admin")
public class AdminApplicantController {

    private final ApplicantService applicantService;

    public AdminApplicantController(ApplicantService applicantService) {
        this.applicantService = applicantService;
    }

    /** API-RCT-015 지원자 목록 */
    @GetMapping("/recruitments/{rid}/applications")
    public ResponseEntity<ApiResponse<ApplicantListResponse>> list(@PathVariable String rid,
            @RequestParam(required = false) Stage stage,
            @RequestParam(required = false) String track,
            @RequestParam(required = false) StageResult result,
            @RequestParam(required = false) String scoringStatus,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String order,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize) {
        return noStore(applicantService.list(rid, ApplicantListQuery.of(
                stage, track, result, scoringStatus, keyword, sort, order, page, pageSize)));
    }

    /** API-RCT-016 지원서 상세 */
    @GetMapping("/applications/{aid}")
    public ResponseEntity<ApiResponse<ApplicationDetailResponse>> get(@PathVariable String aid) {
        return noStore(applicantService.get(aid));
    }

    private static <T> ResponseEntity<ApiResponse<T>> noStore(T data) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.ok(data));
    }
}
