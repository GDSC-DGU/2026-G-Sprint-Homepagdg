package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.common.response.ApiResponse;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * [API-RCT-030] 일일 작업. Cloud Scheduler(서비스 계정)만 호출한다.
 * 인증은 {@code /internal/**} 필터(InternalAuthFilter)가 맡는다.
 */
@RestController
@RequestMapping("/internal/jobs/daily")
public class RecruitmentDailyJobController {

    private final RecruitmentDailyJobService dailyJobService;

    RecruitmentDailyJobController(RecruitmentDailyJobService dailyJobService) {
        this.dailyJobService = dailyJobService;
    }

    @PostMapping
    ApiResponse<RecruitmentDailyJobService.Result> run() {
        return ApiResponse.ok(dailyJobService.run());
    }
}
