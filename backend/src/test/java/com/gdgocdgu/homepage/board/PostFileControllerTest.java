package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

/**
 * API-BRD-009 · 010과 글의 첨부 연결을 에뮬레이터의 실제 문서로 확인한다. 파일 본문만 메모리에 둔다. 데이터는 모두 가짜 값.
 * 에뮬레이터가 꺼져 있으면 건너뛴다. CI는 에뮬레이터를 띄운 채 실행한다.
 */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class PostFileControllerTest {

    @TestConfiguration
    static class MemoryStorage {

        @Bean
        @Primary
        PostFileStorage memoryStorage() {
            return new PostFileStorage() {
                private final InMemoryPostFiles files = new InMemoryPostFiles();

                @Override
                public void save(PostFile file, byte[] content) {
                    files.save(file, content);
                }

                @Override
                public String downloadUrl(PostFile file, Duration validFor) {
                    return files.downloadUrl(file, validFor);
                }
            };
        }
    }

    private static final String POSTS = "/api/v1/posts";
    private static final String ADMIN_POSTS = "/api/v1/admin/posts";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    private String member;
    private String admin;

    @BeforeEach
    void 에뮬레이터를_비우고_회원과_운영진이_로그인한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        member = AuthTestSessions.generalBearer(firestore);
        admin = AuthTestSessions.adminBearer(firestore);
    }

    @Test
    void 글에_붙이면_보이고_내려받을_수_있고_빼면_닫힌다() throws Exception {
        String first = upload(member, "모집안내.pdf");
        String second = upload(member, "둘째.pdf");
        download(first).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FILE_NOT_FOUND"));

        String id = write(member, second, first);
        mockMvc.perform(get(POSTS + "/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.attachments[*].fileId").value(contains(second, first)))
                .andExpect(jsonPath("$.data.attachments[1].fileName").value("모집안내.pdf"))
                .andExpect(jsonPath("$.data.attachments[1].size").value(PostFileServiceTest.PDF.length));
        mockMvc.perform(as(admin, get(ADMIN_POSTS).param("board", "TEAMS")))
                .andExpect(jsonPath("$.data.content[0].attachments[*].fileId").value(contains(second, first)));
        download(first).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.downloadUrl").value(startsWith("https://storage.example.com/posts/" + first)))
                .andExpect(jsonPath("$.data.expiresAt").isNotEmpty());

        // 하나를 다른 파일로 바꾼다. 그대로 둔 파일은 계속 연결돼 있다
        String third = upload(member, "셋째.pdf");
        save(member, put(POSTS + "/" + id), first, third).andExpect(status().isOk());
        mockMvc.perform(get(POSTS + "/" + id))
                .andExpect(jsonPath("$.data.attachments[*].fileId").value(contains(first, third)))
                .andExpect(jsonPath("$.data.isEdited").value(true));
        download(second).andExpect(status().isNotFound());
        assertThat(file(second).getTimestamp("unlinkedAt")).isNotNull();
        assertThat(file(first).getTimestamp("unlinkedAt")).isNull();

        // 글을 지우면 첨부도 함께 닫힌다
        mockMvc.perform(as(member, delete(POSTS + "/" + id))).andExpect(status().isOk());
        download(first).andExpect(status().isNotFound());
        download(third).andExpect(status().isNotFound());
    }

    @Test
    void 붙일_수_없는_파일이면_글도_저장하지_않는다() throws Exception {
        String mine = upload(member, "내_파일.pdf");
        String others = upload(admin, "남의_파일.pdf");
        String used = upload(member, "쓴_파일.pdf");
        String id = write(member, used);

        for (List<String> ids : List.of(List.of(others), List.of(used), List.of("file_none"), List.of(mine, "file_none"),
                List.of("__x__"), List.of(mine, mine), List.of(mine, used, others))) {
            save(member, post(POSTS), ids.toArray(String[]::new)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_ATTACHMENT"));
            save(member, put(POSTS + "/" + id), ids.contains(used) && ids.size() == 1
                    ? new String[] {"file_none"} : ids.toArray(String[]::new)).andExpect(status().isBadRequest());
        }
        mockMvc.perform(get(POSTS).param("board", "TEAMS")).andExpect(jsonPath("$.data.counts.total").value(1));
        mockMvc.perform(get(POSTS + "/" + id)).andExpect(jsonPath("$.data.attachments[*].fileId").value(contains(used)));
        assertThat(file(mine).getString("postId")).isNull();
    }

    @Test
    void 운영진도_소식에_붙이고_회원_글을_지우면_첨부도_닫힌다() throws Exception {
        String notice = upload(admin, "공지.pdf");
        String body = "{\"category\":\"NOTICE\",\"title\":\"공지\",\"content\":\"내용\",\"attachmentIds\":" + json(notice) + "}";
        String id = id(send(admin, post(ADMIN_POSTS), body), "$.data.postId");
        mockMvc.perform(as(admin, get(ADMIN_POSTS + "/" + id)))
                .andExpect(jsonPath("$.data.attachments[0].fileName").value("공지.pdf"));
        download(notice).andExpect(status().isOk());
        send(admin, put(ADMIN_POSTS + "/" + id), "{\"category\":\"NOTICE\",\"title\":\"공지\",\"content\":\"내용\"}")
                .andExpect(status().isOk());
        mockMvc.perform(get(POSTS + "/" + id)).andExpect(jsonPath("$.data.attachments").value(empty()));
        download(notice).andExpect(status().isNotFound());

        String attached = upload(member, "모집.pdf");
        String post = write(member, attached);
        send(admin, delete(ADMIN_POSTS), "{\"postIds\":" + json(post, id) + "}")
                .andExpect(jsonPath("$.data.deletedCount").value(2));
        download(attached).andExpect(status().isNotFound());
        assertThat(file(attached).getString("postId")).isNull();
    }

    @Test
    void 로그인하지_않았거나_파일이_아니면_거절한다() throws Exception {
        mockMvc.perform(multipart("/api/v1/files").file(pdf("a.pdf"))).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        mockMvc.perform(as(member, multipart("/api/v1/files"))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE"));
        mockMvc.perform(as(member, multipart("/api/v1/files").file(new MockMultipartFile("file", "a.pdf",
                "application/pdf", new byte[] {1, 2})))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE"));
        send(member, post("/api/v1/files"), "{}").andExpect(status().isBadRequest());
        for (String id : List.of("file_none", "__x__", "post_1")) {
            download(id).andExpect(status().isNotFound());
        }
        assertThat(firestore.collection("postFiles").get().get().isEmpty()).isTrue();
    }

    private String upload(String bearer, String name) throws Exception {
        return id(mockMvc.perform(as(bearer, multipart("/api/v1/files").file(pdf(name)))), "$.data.fileId");
    }

    private static MockMultipartFile pdf(String name) {
        return new MockMultipartFile("file", name, "application/pdf", PostFileServiceTest.PDF);
    }

    private String write(String bearer, String... fileIds) throws Exception {
        return id(save(bearer, post(POSTS), fileIds), "$.data.postId");
    }

    private ResultActions save(String bearer, AbstractMockHttpServletRequestBuilder<?> request, String... fileIds)
            throws Exception {
        return send(bearer, request, "{\"board\":\"TEAMS\",\"category\":\"STUDY\",\"title\":\"제목\",\"content\":\"내용\","
                + "\"startDate\":\"2026-11-10\",\"endDate\":\"2099-12-31\",\"attachmentIds\":" + json(fileIds) + "}");
    }

    private ResultActions download(String fileId) throws Exception {
        return mockMvc.perform(get("/api/v1/files/" + fileId + "/download"));
    }

    private DocumentSnapshot file(String fileId) throws Exception {
        return firestore.collection("postFiles").document(fileId).get().get();
    }

    private static String json(String... ids) {
        return Stream.of(ids).map(id -> "\"" + id + "\"").collect(Collectors.joining(",", "[", "]"));
    }

    private static String id(ResultActions created, String path) throws Exception {
        return JsonPath.read(created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), path);
    }

    private ResultActions send(String bearer, AbstractMockHttpServletRequestBuilder<?> request, String body)
            throws Exception {
        return mockMvc.perform(as(bearer, request).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static <B extends AbstractMockHttpServletRequestBuilder<?>> B as(String bearer, B request) {
        request.header(HttpHeaders.AUTHORIZATION, bearer);
        return request;
    }
}
