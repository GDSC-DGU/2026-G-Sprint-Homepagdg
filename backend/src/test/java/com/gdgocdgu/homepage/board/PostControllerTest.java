package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.gdgocdgu.homepage.auth.AuthTestSessions;
import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * API-BRD-001 ~ 005 · 007 · 008을 에뮬레이터의 실제 문서와 실제 로그인 세션으로 확인한다. 데이터는 모두 가짜 값.
 * 에뮬레이터가 꺼져 있으면 건너뛴다. CI는 에뮬레이터를 띄운 채 실행한다.
 */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class PostControllerTest {

    private static final String POSTS = "/api/v1/posts";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    private String writer;
    private String other;

    @BeforeEach
    void 에뮬레이터를_비우고_두_사람이_로그인한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        writer = AuthTestSessions.generalBearer(firestore);
        other = AuthTestSessions.adminBearer(firestore);
    }

    @Test
    void 쓴_글이_목록과_상세에_명세의_모양으로_나온다() throws Exception {
        String id = write(body("알고리즘 스터디", "2099-12-31", ",\"parts\":[\"BACKEND\",\"AI\"],\"headcount\":3,"
                + "\"contactUrl\":\"https://open.kakao.com/o/example\",\"attachmentIds\":[]"));
        firestore.collection("posts").document(id).update("createdAt", Timestamp.parseTimestamp("2026-11-05T12:00:00Z")).get();

        mockMvc.perform(get(POSTS).param("board", "TEAMS"))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"pinned\":[],\"content\":[{"
                        + "\"postId\":\"" + id + "\",\"category\":\"STUDY\",\"title\":\"알고리즘 스터디\",\"content\":\"매주 화요일\","
                        + "\"authorName\":\"테스트 GENERAL\",\"recruitStatus\":\"RECRUITING\",\"startDate\":\"2026-11-10\","
                        + "\"endDate\":\"2099-12-31\",\"parts\":[\"BACKEND\",\"AI\"],\"headcount\":3,"
                        + "\"createdAt\":\"2026-11-05T21:00:00+09:00\",\"viewCount\":0,\"commentCount\":0,\"isEdited\":false}],"
                        + "\"page\":0,\"size\":10,\"totalElements\":1,\"totalPages\":1,"
                        + "\"counts\":{\"total\":1,\"recruiting\":1}}}"));
        mockMvc.perform(as(writer, get(POSTS + "/" + id)))
                .andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"postId\":\"" + id + "\",\"board\":\"TEAMS\","
                        + "\"category\":\"STUDY\",\"title\":\"알고리즘 스터디\",\"content\":\"매주 화요일\","
                        + "\"authorName\":\"테스트 GENERAL\",\"isAdminPost\":false,\"isMine\":true,\"recruitStatus\":\"RECRUITING\","
                        + "\"startDate\":\"2026-11-10\",\"endDate\":\"2099-12-31\",\"parts\":[\"BACKEND\",\"AI\"],\"headcount\":3,"
                        + "\"contactUrl\":\"https://open.kakao.com/o/example\",\"viewCount\":1,\"commentCount\":0,"
                        + "\"isEdited\":false,\"createdAt\":\"2026-11-05T21:00:00+09:00\",\"attachments\":[]}}"));
    }

    @Test
    void 글_읽기는_토큰이_없거나_틀려도_되고_조회수가_오른다() throws Exception {
        String id = write(body("글", "2099-12-31", ""));

        mockMvc.perform(get(POSTS + "/" + id)).andExpect(jsonPath("$.data.isMine").value(false))
                .andExpect(jsonPath("$.data.viewCount").value(1));
        mockMvc.perform(as("Bearer a.b.c", get(POSTS + "/" + id))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isMine").value(false));
        mockMvc.perform(as(other, get(POSTS + "/" + id))).andExpect(jsonPath("$.data.isMine").value(false))
                .andExpect(jsonPath("$.data.viewCount").value(3));
    }

    @Test
    void 작성자는_고치고_지울_수_있고_조회수와_댓글_수는_그대로다() throws Exception {
        String id = write(body("처음 제목", "2099-12-31", ""));
        mockMvc.perform(get(POSTS + "/" + id));
        comment(writer, id, "첫 댓글").andExpect(status().isCreated());

        String changed = body("바꾼 제목", "2099-12-31", ",\"recruitStatus\":\"CLOSED\"");
        send(other, put(POSTS + "/" + id), changed).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
        send(writer, put(POSTS + "/" + id), changed).andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"postId\":\"" + id + "\"}}"));
        mockMvc.perform(get(POSTS + "/" + id))
                .andExpect(jsonPath("$.data.title").value("바꾼 제목"))
                .andExpect(jsonPath("$.data.isEdited").value(true))
                .andExpect(jsonPath("$.data.recruitStatus").value("CLOSED"))
                .andExpect(jsonPath("$.data.viewCount").value(2))
                .andExpect(jsonPath("$.data.commentCount").value(1));

        mockMvc.perform(as(other, delete(POSTS + "/" + id))).andExpect(status().isForbidden());
        mockMvc.perform(as(writer, delete(POSTS + "/" + id))).andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":null}"));
        for (String path : List.of(POSTS + "/" + id, POSTS + "/" + id + "/comments")) {
            mockMvc.perform(get(path)).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("POST_DELETED"));
        }
        comment(writer, id, "늦은 댓글").andExpect(status().isGone());
        mockMvc.perform(get(POSTS).param("board", "TEAMS")).andExpect(jsonPath("$.data.counts.total").value(0));

        DocumentSnapshot doc = firestore.collection("posts").document(id).get().get();
        assertThat(doc.getString("deletedBy")).isEqualTo("test-general");
        assertThat(doc.getTimestamp("deletedAt")).isNotNull();
    }

    @Test
    void 댓글은_작성_순서로_나오고_글쓴이의_댓글을_알려_준다() throws Exception {
        String id = write(body("글", "2099-12-31", ""));
        comment(other, id, " 저도 하고 싶습니다. ").andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.commentId").isNotEmpty());
        comment(writer, id, "환영합니다.").andExpect(status().isCreated());

        mockMvc.perform(get(POSTS + "/" + id + "/comments"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.comments[0].content").value("저도 하고 싶습니다."))
                .andExpect(jsonPath("$.data.comments[0].authorName").value("테스트 ADMIN"))
                .andExpect(jsonPath("$.data.comments[0].isPostAuthor").value(false))
                .andExpect(jsonPath("$.data.comments[1].isPostAuthor").value(true))
                .andExpect(jsonPath("$.data.page").value(0))
                .andExpect(jsonPath("$.data.size").value(100))
                .andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.totalPages").value(1));
        comment(writer, id, "가".repeat(166)).andExpect(status().isCreated());
        comment(writer, id, "가".repeat(167)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        comment(writer, "post_missing", "댓글").andExpect(status().isNotFound());
    }

    @Test
    void 동시에_단_댓글도_모두_센다() throws Exception {
        String id = write(body("글", "2099-12-31", ""));

        IntStream.range(0, 5).parallel().forEach(i -> {
            try {
                comment(writer, id, "댓글 " + i).andExpect(status().isCreated());
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        });

        assertThat(firestore.collection("posts").document(id).get().get().getLong("commentCount")).isEqualTo(5);
    }

    @Test
    void 쓰기는_로그인해야_한다() throws Exception {
        String valid = body("글", "2099-12-31", "");
        for (MockHttpServletRequestBuilder request : List.of(post(POSTS), put(POSTS + "/post_1"), delete(POSTS + "/post_1"),
                post(POSTS + "/post_1/comments"))) {
            // 본문이 틀렸어도 로그인 여부를 먼저 본다
            mockMvc.perform(request.contentType(MediaType.APPLICATION_JSON).content("{}"))
                    .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
        }
        send("Bearer a.b.c", post(POSTS), valid).andExpect(status().isUnauthorized());
    }

    @Test
    void 정해지지_않은_값은_400_VALIDATION_FAILED다() throws Exception {
        for (String query : List.of("", "?board=FREE", "?board=TEAMS&category=NONE", "?board=TEAMS&recruitStatus=OPEN",
                "?board=TEAMS&part=PM", "?board=TEAMS&sort=OLDEST", "?board=TEAMS&page=a", "?board=TEAMS&page=-1")) {
            mockMvc.perform(get(POSTS + query)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        send(writer, post(POSTS), body("글", "2026-13-40", "")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        send(writer, post(POSTS), body("글", "2099-12-31", ",\"attachmentIds\":[\"file_1\"]"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_ATTACHMENT"));
        send(writer, post(POSTS), "{\"board\":\"COMMUNITY\",\"category\":\"NOTICE\",\"title\":\"공지\",\"content\":\"내용\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ADMIN_ONLY_CATEGORY"));
    }

    private static String body(String title, String endDate, String more) {
        return "{\"board\":\"TEAMS\",\"category\":\"STUDY\",\"title\":\"" + title + "\",\"content\":\"매주 화요일\","
                + "\"startDate\":\"2026-11-10\",\"endDate\":\"" + endDate + "\"" + more + "}";
    }

    private String write(String body) throws Exception {
        String response = send(writer, post(POSTS), body).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(response, "$.data.postId");
    }

    private ResultActions comment(String bearer, String postId, String text) throws Exception {
        return send(bearer, post(POSTS + "/" + postId + "/comments"), "{\"content\":\"" + text + "\"}");
    }

    private ResultActions send(String bearer, MockHttpServletRequestBuilder request, String body) throws Exception {
        return mockMvc.perform(as(bearer, request).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static MockHttpServletRequestBuilder as(String bearer, MockHttpServletRequestBuilder request) {
        return request.header(HttpHeaders.AUTHORIZATION, bearer);
    }
}
