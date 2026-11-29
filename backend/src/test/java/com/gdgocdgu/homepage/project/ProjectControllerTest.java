package com.gdgocdgu.homepage.project;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.web.servlet.MockMvc;

/**
 * API-PRJ-001의 HTTP 응답 형식(JSON 필드 · 상태 · 오류 코드)을 확인한다.
 * 저장소는 가짜(InMemory)를 끼워 넣어 에뮬레이터 없이 실행된다. Firestore 변환은 별도 테스트에서 본다.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ProjectControllerTest {

    @TestConfiguration
    static class FakeRepositoryConfig {
        @Bean
        @Primary
        ProjectRepository fakeProjectRepository() {
            return InMemoryProjectRepository.of(
                    new Project("prj_a1b2c3", "동국 식단 알리미", "학식 메뉴를 매일 알려주는 서비스", "설명", "4",
                            List.of("테스트 회원"),
                            List.of(new Project.Link("GitHub", "https://github.com/example/repo")),
                            true, false, Instant.parse("2026-10-01T00:00:00Z"), null, null, null),
                    new Project("prj_private", "비공개 프로젝트", "요약", "설명", "4",
                            List.of(), List.of(), false, false, Instant.parse("2026-11-01T00:00:00Z"),
                            null, null, null));
        }
    }

    @Autowired
    MockMvc mockMvc;

    @Test
    void 공개_프로젝트_목록을_명세_형식으로_돌려준다() throws Exception {
        mockMvc.perform(get("/api/v1/projects"))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"content\":[{"
                        + "\"projectId\":\"prj_a1b2c3\",\"thumbnailUrl\":null,\"title\":\"동국 식단 알리미\","
                        + "\"summary\":\"학식 메뉴를 매일 알려주는 서비스\",\"cohort\":\"4\"}],"
                        + "\"page\":0,\"size\":12,\"totalElements\":1,\"totalPages\":1}}"));
    }

    @Test
    void 검색_결과가_없으면_빈_content를_돌려준다() throws Exception {
        mockMvc.perform(get("/api/v1/projects").param("keyword", "없는검색어").param("page", "0").param("size", "12"))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"content\":[],"
                        + "\"page\":0,\"size\":12,\"totalElements\":0,\"totalPages\":0}}"));
    }

    @Test
    void 범위_밖_size는_400_INVALID_PAGE_REQUEST다() throws Exception {
        mockMvc.perform(get("/api/v1/projects").param("size", "51"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("{\"success\":false,\"code\":\"INVALID_PAGE_REQUEST\","
                        + "\"message\":\"페이지 정보가 올바르지 않습니다.\"}"));
    }

    @Test
    void 공개_프로젝트_상세를_명세_형식으로_돌려준다() throws Exception {
        mockMvc.perform(get("/api/v1/projects/prj_a1b2c3"))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{"
                        + "\"projectId\":\"prj_a1b2c3\",\"title\":\"동국 식단 알리미\","
                        + "\"summary\":\"학식 메뉴를 매일 알려주는 서비스\",\"description\":\"설명\",\"cohort\":\"4\","
                        + "\"thumbnailUrl\":null,\"images\":[],\"members\":[\"테스트 회원\"],"
                        + "\"links\":[{\"label\":\"GitHub\",\"url\":\"https://github.com/example/repo\"}]}}"));
    }

    @Test
    void 비공개_프로젝트_상세는_404_NOT_FOUND다() throws Exception {
        mockMvc.perform(get("/api/v1/projects/prj_private"))
                .andExpect(status().isNotFound())
                .andExpect(content().string(
                        "{\"success\":false,\"code\":\"NOT_FOUND\",\"message\":\"프로젝트를 찾을 수 없습니다.\"}"));
    }

    @Test
    void 숫자가_아닌_page는_공통_처리기가_400_VALIDATION_FAILED로_돌려준다() throws Exception {
        mockMvc.perform(get("/api/v1/projects").param("page", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("{\"success\":false,\"code\":\"VALIDATION_FAILED\","
                        + "\"message\":\"요청 형식이 올바르지 않습니다.\"}"));
    }
}
