package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;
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
import java.util.Collections;
import java.util.List;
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
 * API-BRD-011 ~ 017을 에뮬레이터의 실제 문서와 실제 로그인 세션으로 확인한다. 데이터는 모두 가짜 값.
 * 에뮬레이터가 꺼져 있으면 건너뛴다. CI는 에뮬레이터를 띄운 채 실행한다.
 */
@SpringBootTest(properties = {
        "AUTH_USERS_COLLECTION=users",
        "AUTH_USER_ACTIVE_FIELD=isActive",
        "AUTH_ACCESS_TOKEN_SECRET=" + AuthTestSessions.SIGNING_KEY
})
@AutoConfigureMockMvc
class AdminBoardControllerTest {

    private static final String POSTS = "/api/v1/admin/posts";
    private static final String COMMENTS = "/api/v1/admin/comments";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    Firestore firestore;

    @Autowired
    FirestoreProperties properties;

    private String admin;
    private String member;

    @BeforeEach
    void 에뮬레이터를_비우고_운영진과_회원이_로그인한다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
        admin = AuthTestSessions.adminBearer(firestore);
        member = AuthTestSessions.generalBearer(firestore);
    }

    @Test
    void 운영진이_쓴_소식은_운영진_이름으로_보이고_누가_썼는지는_관리자만_본다() throws Exception {
        String id = notice("SESSION", "정기 세션", ",\"startDate\":\"2026-11-12\",\"endDate\":\"2026-11-12\",\"attachmentIds\":[]");
        firestore.collection("posts").document(id).update("createdAt", Timestamp.parseTimestamp("2026-11-05T12:00:00Z")).get();

        mockMvc.perform(as(admin, get(POSTS + "/" + id))).andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"postId\":\"" + id + "\",\"board\":\"COMMUNITY\","
                        + "\"category\":\"SESSION\",\"title\":\"정기 세션\",\"content\":\"내용\",\"authorName\":\"운영진\","
                        + "\"isAdminPost\":true,\"recruitStatus\":null,\"startDate\":\"2026-11-12\",\"endDate\":\"2026-11-12\","
                        + "\"parts\":[],\"headcount\":null,\"contactUrl\":null,\"viewCount\":0,\"commentCount\":0,"
                        + "\"isEdited\":false,\"createdAt\":\"2026-11-05T21:00:00+09:00\",\"createdBy\":\"테스트 ADMIN\","
                        + "\"updatedAt\":null,\"updatedBy\":null,\"attachments\":[]}}"));
        mockMvc.perform(as(admin, get("/api/v1/posts/" + id)))
                .andExpect(jsonPath("$.data.authorName").value("운영진"))
                .andExpect(jsonPath("$.data.isAdminPost").value(true))
                .andExpect(jsonPath("$.data.isMine").value(false))
                .andExpect(jsonPath("$.data.createdBy").doesNotExist());
        // 회원용 수정 · 삭제로는 운영진 글을 건드릴 수 없다
        mockMvc.perform(as(admin, delete("/api/v1/posts/" + id))).andExpect(status().isForbidden());
    }

    @Test
    void 운영진_글을_고치면_고친_사람과_시각이_남는다() throws Exception {
        String id = notice("NOTICE", "공지", "");
        String same = "{\"category\":\"NOTICE\",\"title\":\"공지\",\"content\":\"내용\"}";

        send(admin, put(POSTS + "/" + id), same).andExpect(status().isOk());
        mockMvc.perform(as(admin, get(POSTS + "/" + id))).andExpect(jsonPath("$.data.isEdited").value(false))
                .andExpect(jsonPath("$.data.updatedBy").value(nullValue()));

        send(admin, put(POSTS + "/" + id), "{\"category\":\"EVENT\",\"title\":\"행사\",\"content\":\"내용\","
                + "\"startDate\":\"2026-12-01\",\"endDate\":\"2026-12-02\"}").andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"postId\":\"" + id + "\"}}"));
        mockMvc.perform(as(admin, get(POSTS + "/" + id))).andExpect(jsonPath("$.data.category").value("EVENT"))
                .andExpect(jsonPath("$.data.endDate").value("2026-12-02"))
                .andExpect(jsonPath("$.data.isEdited").value(true))
                .andExpect(jsonPath("$.data.updatedBy").value("테스트 ADMIN"))
                .andExpect(jsonPath("$.data.updatedAt").isNotEmpty());
    }

    @Test
    void 회원_글은_읽고_지울_수만_있다() throws Exception {
        String id = recruit("스터디");

        mockMvc.perform(as(admin, get(POSTS + "/" + id))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.isAdminPost").value(false))
                .andExpect(jsonPath("$.data.authorName").value("테스트 GENERAL"))
                .andExpect(jsonPath("$.data.recruitStatus").value("RECRUITING"))
                .andExpect(jsonPath("$.data.parts").value(contains("AI")))
                .andExpect(jsonPath("$.data.createdBy").value(nullValue()));
        send(admin, put(POSTS + "/" + id), "{\"category\":\"NOTICE\",\"title\":\"공지\",\"content\":\"내용\"}")
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("MEMBER_POST"));
        // 관리자가 읽어도 조회수는 오르지 않는다
        assertThat(firestore.collection("posts").document(id).get().get().getLong("viewCount")).isZero();
    }

    @Test
    void 목록은_게시판별_최신순이고_분류와_검색어로_거른다() throws Exception {
        String notice = notice("NOTICE", "첫 공지", "");
        String info = send(member, post("/api/v1/posts"), "{\"board\":\"COMMUNITY\",\"category\":\"INFO\",\"title\":\"자료 공유\","
                + "\"content\":\"링크\"}").andReturn().getResponse().getContentAsString();
        String event = notice("EVENT", "행사", ",\"startDate\":\"2026-12-01\",\"endDate\":\"2026-12-01\"");
        recruit("팀원 모집");

        mockMvc.perform(as(admin, get(POSTS).param("board", "COMMUNITY"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[*].postId")
                        .value(contains(event, JsonPath.read(info, "$.data.postId"), notice)))
                .andExpect(jsonPath("$.data.size").value(10)).andExpect(jsonPath("$.data.totalElements").value(3));
        mockMvc.perform(as(admin, get(POSTS).param("board", "COMMUNITY").param("category", "NOTICE")))
                .andExpect(jsonPath("$.data.content[*].postId").value(contains(notice)));
        mockMvc.perform(as(admin, get(POSTS).param("board", "COMMUNITY").param("keyword", "운영진 공지")))
                .andExpect(jsonPath("$.data.content[*].postId").value(contains(notice)));
        mockMvc.perform(as(admin, get(POSTS).param("board", "COMMUNITY").param("size", "2").param("page", "1")))
                .andExpect(jsonPath("$.data.content[*].postId").value(contains(notice)))
                .andExpect(jsonPath("$.data.totalPages").value(2));
        mockMvc.perform(as(admin, get(POSTS).param("board", "TEAMS")))
                .andExpect(jsonPath("$.data.content[0].title").value("팀원 모집"))
                .andExpect(jsonPath("$.data.totalElements").value(1));
    }

    @Test
    void 글을_한꺼번에_지우면_댓글도_목록에서_빠진다() throws Exception {
        String first = recruit("하나");
        String second = recruit("둘");
        String third = recruit("셋");
        comment(first, "첫 글의 댓글");
        comment(third, "셋째 글의 댓글");

        send(admin, delete(POSTS), "{\"postIds\":[\"" + first + "\",\"" + second + "\",\"" + first
                + "\",\"post_missing\",\"a/b\",\"__x__\"]}").andExpect(status().isOk())
                .andExpect(content().string("{\"success\":true,\"data\":{\"deletedCount\":2}}"));
        send(admin, delete(POSTS), "{\"postIds\":[\"" + first + "\"]}")
                .andExpect(jsonPath("$.data.deletedCount").value(0));

        mockMvc.perform(as(admin, get(POSTS).param("board", "TEAMS")))
                .andExpect(jsonPath("$.data.content[*].postId").value(contains(third)));
        mockMvc.perform(as(admin, get(COMMENTS).param("board", "TEAMS")))
                .andExpect(jsonPath("$.data.content[*].content").value(contains("셋째 글의 댓글")));
        mockMvc.perform(as(admin, get(POSTS + "/" + first))).andExpect(status().isGone());
        DocumentSnapshot doc = firestore.collection("posts").document(first).get().get();
        assertThat(doc.getString("deletedBy")).isEqualTo("test-admin");
        assertThat(doc.getTimestamp("deletedAt")).isNotNull();
    }

    @Test
    void 댓글_목록은_최신순이고_지우면_글의_댓글_수도_준다() throws Exception {
        String post = recruit("모집 글");
        String first = comment(post, "저도 하고 싶습니다");
        String second = comment(post, "질문 있습니다");
        comment(post, "환영합니다");

        mockMvc.perform(as(admin, get(COMMENTS).param("board", "TEAMS"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[*].content").value(contains("환영합니다", "질문 있습니다", "저도 하고 싶습니다")))
                .andExpect(jsonPath("$.data.content[0].postId").value(post))
                .andExpect(jsonPath("$.data.content[0].postTitle").value("모집 글"))
                .andExpect(jsonPath("$.data.content[0].authorName").value("테스트 GENERAL"))
                .andExpect(jsonPath("$.data.content[0].createdAt").isNotEmpty());
        mockMvc.perform(as(admin, get(COMMENTS).param("board", "TEAMS").param("keyword", "general 질문")))
                .andExpect(jsonPath("$.data.content[*].commentId").value(contains(second)));

        send(admin, delete(COMMENTS), "{\"commentIds\":[\"" + first + "\",\"" + second + "\",\"cmt_missing\"]}")
                .andExpect(content().string("{\"success\":true,\"data\":{\"deletedCount\":2}}"));
        send(admin, delete(COMMENTS), "{\"commentIds\":[\"" + first + "\"]}")
                .andExpect(jsonPath("$.data.deletedCount").value(0));
        mockMvc.perform(get("/api/v1/posts/" + post + "/comments"))
                .andExpect(jsonPath("$.data.comments[*].content").value(contains("환영합니다")));
        assertThat(firestore.collection("posts").document(post).get().get().getLong("commentCount")).isEqualTo(1);
    }

    @Test
    void 잘못된_입력은_이유에_맞는_코드로_거절한다() throws Exception {
        String base = "\"title\":\"제목\",\"content\":\"내용\"";
        rejected("{\"category\":\"SESSION\"," + base + "}", "PERIOD_REQUIRED");
        rejected("{\"category\":\"EVENT\"," + base + ",\"startDate\":\"2026-12-02\",\"endDate\":\"2026-12-01\"}", "VALIDATION_FAILED");
        rejected("{\"category\":\"STUDY\"," + base + "}", "VALIDATION_FAILED");
        rejected("{\"category\":\"NOTICE\",\"title\":\" \",\"content\":\"내용\"}", "VALIDATION_FAILED");
        rejected("{\"category\":\"NOTICE\"," + base + ",\"attachmentIds\":[\"file_1\"]}", "INVALID_ATTACHMENT");
        // 세션 · 행사가 아니면 보낸 기간을 저장하지 않는다
        String id = notice("NOTICE", "공지", ",\"startDate\":\"2026-12-01\",\"endDate\":\"2026-12-01\"");
        mockMvc.perform(as(admin, get(POSTS + "/" + id))).andExpect(jsonPath("$.data.startDate").value(nullValue()));

        for (String ids : List.of("null", "[]", "[null]", "[\"" + String.join("\",\"", Collections.nCopies(101, "post_1")) + "\"]")) {
            send(admin, delete(POSTS), "{\"postIds\":" + ids + "}").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
            send(admin, delete(COMMENTS), "{\"commentIds\":" + ids + "}").andExpect(status().isBadRequest());
        }
        for (String query : List.of("", "?board=TEAMS&size=0", "?board=TEAMS&size=101", "?board=TEAMS&page=-1",
                "?board=TEAMS&category=NOTICE")) {
            mockMvc.perform(as(admin, get(POSTS + query))).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        mockMvc.perform(as(admin, get(POSTS + "/__x__"))).andExpect(status().isNotFound());
    }

    @Test
    void 운영진만_쓸_수_있다() throws Exception {
        for (MockHttpServletRequestBuilder request : List.of(get(POSTS), get(COMMENTS), delete(POSTS), delete(COMMENTS),
                post(POSTS), get(POSTS + "/post_1"), put(POSTS + "/post_1"))) {
            request.contentType(MediaType.APPLICATION_JSON).content("{}").param("board", "TEAMS");
            mockMvc.perform(request).andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.code").value("AUTH_REQUIRED"));
            mockMvc.perform(as(member, request)).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("FORBIDDEN"));
        }
    }

    private void rejected(String body, String code) throws Exception {
        send(admin, post(POSTS), body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(code));
    }

    private String notice(String category, String title, String more) throws Exception {
        return id(send(admin, post(POSTS), "{\"category\":\"" + category + "\",\"title\":\"" + title + "\",\"content\":\"내용\""
                + more + "}"), "$.data.postId");
    }

    private String recruit(String title) throws Exception {
        return id(send(member, post("/api/v1/posts"), "{\"board\":\"TEAMS\",\"category\":\"STUDY\",\"title\":\"" + title
                + "\",\"content\":\"내용\",\"startDate\":\"2026-11-10\",\"endDate\":\"2099-12-31\",\"parts\":[\"AI\"]}"), "$.data.postId");
    }

    private String comment(String postId, String text) throws Exception {
        return id(send(member, post("/api/v1/posts/" + postId + "/comments"), "{\"content\":\"" + text + "\"}"),
                "$.data.commentId");
    }

    private static String id(ResultActions created, String path) throws Exception {
        return JsonPath.read(created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), path);
    }

    private ResultActions send(String bearer, MockHttpServletRequestBuilder request, String body) throws Exception {
        return mockMvc.perform(as(bearer, request).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static MockHttpServletRequestBuilder as(String bearer, MockHttpServletRequestBuilder request) {
        return request.header(HttpHeaders.AUTHORIZATION, bearer);
    }
}
