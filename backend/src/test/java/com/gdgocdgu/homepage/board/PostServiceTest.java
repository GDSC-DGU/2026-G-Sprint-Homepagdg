package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.board.PostPageResponse.PostSummaryResponse;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.error.ErrorCode;
import com.gdgocdgu.homepage.common.time.KstTime;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** 게시글 규칙(거르기 · 정렬 · 모집 상태 · 작성자 확인 · 입력 검사). 이름은 모두 가짜 값. */
class PostServiceTest {

    /** KST 2026-11-10 00:30. UTC로는 아직 9일이라 날짜를 KST로 세는지도 함께 본다. */
    private static final Instant NOW = Instant.parse("2026-11-09T15:30:00Z");
    private static final LocalDate TODAY = LocalDate.parse("2026-11-10");
    private static final AuthenticatedMember WRITER = new AuthenticatedMember("usr_a", "예시 작성자", "GENERAL");
    private static final AuthenticatedMember OTHER = new AuthenticatedMember("usr_b", "예시 회원", "GENERAL");

    private static PostService service(PostRepository repository) {
        Clock clock = Clock.fixed(NOW, KstTime.ZONE);
        InMemoryPostFiles files = new InMemoryPostFiles();
        return new PostService(repository, new PostFileService(files, files, clock), clock);
    }

    // ── 목록 ──

    @Test
    void 최신순으로_10개씩_주고_거르기_전_글_수도_알린다() {
        InMemoryPostRepository repository = new InMemoryPostRepository();
        for (int i = 1; i <= 12; i++) {
            repository.create(teams("post_" + i, i).build());
        }
        repository.create(teams("post_closed", 0).closed().build());
        repository.create(teams("post_deleted", 20).deleted().build());

        PostPageResponse first = service(repository).list(query().build());
        PostPageResponse second = service(repository).list(query().page(1).build());

        assertThat(first.content()).hasSize(10).first().extracting(PostSummaryResponse::postId).isEqualTo("post_12");
        assertThat(ids(second)).containsExactly("post_2", "post_1", "post_closed");
        assertThat(second.totalElements()).isEqualTo(13);
        assertThat(second.totalPages()).isEqualTo(2);
        assertThat(second.counts()).isEqualTo(new PostPageResponse.Counts(13, 12));
        assertThat(service(repository).list(query().page(9).build()).content()).isEmpty();

        PostPageResponse all = service(repository).list(query().size(100).build());
        assertThat(all.content()).hasSize(13);
        assertThat(all.size()).isEqualTo(100);
        assertThat(all.totalPages()).isEqualTo(1);
    }

    @Test
    void 종료일_다음_날_0시부터_마감이고_직접_마감하면_바로_마감이다() {
        PostService service = service(new InMemoryPostRepository(
                teams("post_today", 3).ends("2026-11-10").build(),
                teams("post_yesterday", 2).ends("2026-11-09").build(),
                teams("post_closed", 1).ends("2026-12-01").closed().build()));

        assertThat(ids(service.list(query().status(RecruitStatus.RECRUITING).build()))).containsExactly("post_today");
        assertThat(ids(service.list(query().status(RecruitStatus.CLOSED).build())))
                .containsExactly("post_yesterday", "post_closed");
    }

    @Test
    void 분류와_파트와_검색어를_함께_적용한다() {
        PostService service = service(new InMemoryPostRepository(
                teams("post_study", 4).category(PostCategory.STUDY).title("Spring 책 읽기").build(),
                teams("post_front", 3).title("spring 앱").parts(TeamPart.FRONTEND).build(),
                teams("post_back", 2).title("앱").body("SPRING 서버").parts(TeamPart.BACKEND, TeamPart.AI).build(),
                teams("post_any", 1).title("Spring 해커톤").build()));

        assertThat(ids(service.list(query().keyword(" spring  앱 ").build()))).containsExactly("post_front", "post_back");
        assertThat(ids(service.list(query().keyword("예시 작성자").category(PostCategory.STUDY).build())))
                .containsExactly("post_study");
        // 파트를 고르지 않은 글은 모든 파트를 구하는 글이다
        assertThat(ids(service.list(query().part(TeamPart.BACKEND).category(PostCategory.PROJECT).build())))
                .containsExactly("post_back", "post_any");
    }

    @Test
    void 마감_임박순은_모집_중인_글을_종료일_순으로_먼저_둔다() {
        PostService service = service(new InMemoryPostRepository(
                teams("post_far", 5).ends("2026-12-01").build(),
                teams("post_ended", 4).ends("2026-11-01").build(),
                teams("post_near", 3).ends("2026-11-11").views(50).build(),
                teams("post_closed", 2).ends("2026-11-10").closed().views(99).build()));

        assertThat(ids(service.list(query().sort(PostSort.DEADLINE).build())))
                .containsExactly("post_near", "post_far", "post_ended", "post_closed");
        assertThat(ids(service.list(query().sort(PostSort.VIEWS).build())))
                .containsExactly("post_closed", "post_near", "post_far", "post_ended");
    }

    @Test
    void 소식의_전체_탭에서만_최신_공지_3개를_위에_고정한다() {
        InMemoryPostRepository repository = new InMemoryPostRepository();
        for (int i = 1; i <= 4; i++) {
            repository.create(community("post_notice" + i, i, PostCategory.NOTICE));
        }
        repository.create(community("post_info", 9, PostCategory.INFO));
        PostService service = service(repository);

        PostPageResponse all = service.list(new PostQuery(Board.COMMUNITY, null, null, null, "", null, null, null));
        assertThat(all.pinned()).extracting(PostSummaryResponse::postId)
                .containsExactly("post_notice4", "post_notice3", "post_notice2");
        assertThat(ids(all)).containsExactly("post_info", "post_notice1");
        assertThat(all.totalElements()).isEqualTo(2);
        assertThat(all.counts()).isEqualTo(new PostPageResponse.Counts(5, 0));

        PostPageResponse notices =
                service.list(new PostQuery(Board.COMMUNITY, PostCategory.NOTICE, null, null, null, null, null, null));
        assertThat(notices.pinned()).isEmpty();
        assertThat(notices.content()).hasSize(4);
    }

    @Test
    void 다른_게시판의_분류나_범위를_벗어난_쪽과_개수는_400이다() {
        PostService service = service(new InMemoryPostRepository());

        assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.list(query().category(PostCategory.NOTICE).build()));
        assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.list(query().page(-1).build()));
        assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.list(query().size(0).build()));
        assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.list(query().size(101).build()));
    }

    // ── 조회 ──

    @Test
    void 작성자에게만_isMine이고_운영진_글은_항상_아니다() {
        Post admin = new Post("post_admin", Board.COMMUNITY, community("x", 1, PostCategory.NOTICE).content(),
                WRITER.userId(), "운영진", new Post.AdminLog("예시 운영진", null, null), false, 0, 0, false, false, NOW);
        PostService service = service(new InMemoryPostRepository(teams("post_1", 1).views(7).build(), admin));

        assertThat(service.get("post_1", WRITER.userId()).isMine()).isTrue();
        assertThat(service.get("post_1", OTHER.userId()).isMine()).isFalse();
        assertThat(service.get("post_1", null).isMine()).isFalse();
        assertThat(service.get("post_1", null).viewCount()).isEqualTo(8);
        assertThat(service.get("post_admin", WRITER.userId()).isMine()).isFalse();
        assertThat(service.get("post_admin", WRITER.userId()).recruitStatus()).isNull();
    }

    @Test
    void 조회수를_못_올려도_글은_보여_준다() {
        InMemoryPostRepository repository = new InMemoryPostRepository(teams("post_1", 1).views(7).build());
        repository.viewCountFails = true;

        assertThat(service(repository).get("post_1", null).viewCount()).isEqualTo(7);
    }

    @Test
    void 없는_글은_404이고_삭제된_글은_410이다() {
        PostService service = service(new InMemoryPostRepository(teams("post_deleted", 1).deleted().build()));

        assertCode(CommonErrorCode.NOT_FOUND, () -> service.get("post_missing", null));
        assertCode(BoardErrorCode.POST_DELETED, () -> service.get("post_deleted", null));
        assertCode(BoardErrorCode.POST_DELETED, () -> service.update("post_deleted", request().build(), WRITER));
        assertCode(BoardErrorCode.POST_DELETED, () -> service.delete("post_deleted", WRITER));
        assertCode(CommonErrorCode.NOT_FOUND, () -> service.delete("post_missing", WRITER));
    }

    // ── 쓰기 ──

    @Test
    void 글은_로그인한_이름으로_저장된다() {
        InMemoryPostRepository repository = new InMemoryPostRepository();

        String postId = service(repository).create(request().title(" 제목 ").parts(TeamPart.AI, TeamPart.BACKEND, TeamPart.AI)
                .contactUrl(" https://open.kakao.com/o/example ").headcount(3).build(), WRITER).postId();

        Post saved = repository.posts.get(postId);
        assertThat(postId).matches("post_[0-9a-z]{12}");
        assertThat(saved.authorId()).isEqualTo("usr_a");
        assertThat(saved.authorName()).isEqualTo("예시 작성자");
        assertThat(saved.content().title()).isEqualTo("제목");
        assertThat(saved.content().parts()).containsExactly(TeamPart.BACKEND, TeamPart.AI);
        assertThat(saved.content().contactUrl()).isEqualTo("https://open.kakao.com/o/example");
        assertThat(saved.createdAt()).isEqualTo(NOW);
        assertThat(saved.recruitStatus(TODAY)).isEqualTo(RecruitStatus.RECRUITING);
    }

    @Test
    void 소식에는_정보_공유와_기타만_쓸_수_있고_모집_칸은_저장하지_않는다() {
        InMemoryPostRepository repository = new InMemoryPostRepository();
        PostService service = service(repository);

        String postId = service.create(request().board(Board.COMMUNITY).category(PostCategory.INFO)
                .parts(TeamPart.AI).headcount(3).build(), WRITER).postId();
        assertThat(repository.posts.get(postId).content())
                .isEqualTo(new PostContent(PostCategory.INFO, "제목", "내용", null, null, List.of(), null, null, List.of()));

        assertCode(BoardErrorCode.ADMIN_ONLY_CATEGORY, () -> service.create(
                request().board(Board.COMMUNITY).category(PostCategory.NOTICE).build(), WRITER));
        assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.create(
                request().board(Board.COMMUNITY).category(PostCategory.STUDY).build(), WRITER));
    }

    @Test
    void 길이는_UTF8_바이트로_센다() {
        PostService service = service(new InMemoryPostRepository());

        service.create(request().title("가".repeat(100)).body("가".repeat(1000)).build(), WRITER);
        assertCode(CommonErrorCode.VALIDATION_FAILED,
                () -> service.create(request().title("가".repeat(101)).build(), WRITER));
        assertCode(CommonErrorCode.VALIDATION_FAILED,
                () -> service.create(request().body("가".repeat(1000) + "a").build(), WRITER));
    }

    @Test
    void 필수_칸이_비었거나_기간과_인원이_맞지_않으면_400이다() {
        PostService service = service(new InMemoryPostRepository());

        for (RequestBuilder wrong : List.of(request().board(null), request().category(null), request().title("  "),
                request().body(null), request().period(null, "2026-11-20"), request().period("2026-11-10", null),
                request().period("2026-11-20", "2026-11-19"), request().headcount(0), request().headcount(21))) {
            assertCode(CommonErrorCode.VALIDATION_FAILED, () -> service.create(wrong.build(), WRITER));
        }
        assertCode(BoardErrorCode.INVALID_ATTACHMENT,
                () -> service.create(request().attachments("file_1", "file_2", "file_3").build(), WRITER));
    }

    @ParameterizedTest
    @ValueSource(strings = {"javascript:alert(1)", "open.kakao.com/o/a", "ftp://example.com/a", "https://localhost/a",
            "https://user:pw@example.com", "https://exa mple.com", "https:///a"})
    void 연락_링크는_http_주소만_받는다(String url) {
        assertCode(CommonErrorCode.VALIDATION_FAILED,
                () -> service(new InMemoryPostRepository()).create(request().contactUrl(url).build(), WRITER));
    }

    @Test
    void 작성자만_고치고_지울_수_있다() {
        InMemoryPostRepository repository = new InMemoryPostRepository(teams("post_1", 1).build());
        PostService service = service(repository);

        assertCode(BoardErrorCode.NOT_AUTHOR, () -> service.update("post_1", request().build(), OTHER));
        assertCode(BoardErrorCode.NOT_AUTHOR, () -> service.delete("post_1", OTHER));
        service.delete("post_1", WRITER);
        assertThat(repository.posts.get("post_1").deleted()).isTrue();
    }

    @Test
    void 모집_상태만_바꾸면_수정됨이_아니다() {
        InMemoryPostRepository repository = new InMemoryPostRepository();
        PostService service = service(repository);
        String id = service.create(request().build(), WRITER).postId();

        service.update(id, request().status(RecruitStatus.CLOSED).build(), WRITER);
        assertThat(repository.posts.get(id).recruitStatus(TODAY)).isEqualTo(RecruitStatus.CLOSED);
        assertThat(repository.posts.get(id).edited()).isFalse();

        service.update(id, request().title("바꾼 제목").build(), WRITER);
        assertThat(repository.posts.get(id).edited()).isTrue();
        // 상태를 보내지 않으면 직접 마감한 것이 그대로 남는다
        assertThat(repository.posts.get(id).recruitStatus(TODAY)).isEqualTo(RecruitStatus.CLOSED);

        service.update(id, request().title("바꾼 제목").status(RecruitStatus.RECRUITING).build(), WRITER);
        assertThat(repository.posts.get(id).recruitStatus(TODAY)).isEqualTo(RecruitStatus.RECRUITING);
    }

    @Test
    void 저절로_마감된_글은_종료일을_늘리면_다시_모집_중이다() {
        InMemoryPostRepository repository = new InMemoryPostRepository(
                teams("post_ended", 2).ends("2026-11-09").build(),
                teams("post_closed", 1).ends("2026-11-09").closed().build());
        PostService service = service(repository);

        assertCode(BoardErrorCode.RECRUIT_PERIOD_ENDED, () -> service.update("post_ended",
                request().period("2026-11-01", "2026-11-09").status(RecruitStatus.RECRUITING).build(), WRITER));

        service.update("post_ended", request().status(RecruitStatus.CLOSED).build(), WRITER);
        service.update("post_closed", request().status(RecruitStatus.CLOSED).build(), WRITER);
        assertThat(repository.posts.get("post_ended").recruitStatus(TODAY)).isEqualTo(RecruitStatus.RECRUITING);
        assertThat(repository.posts.get("post_closed").recruitStatus(TODAY)).isEqualTo(RecruitStatus.CLOSED);
    }

    // ── 도우미 ──

    private static void assertCode(ErrorCode expected, ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(expected));
    }

    private static List<String> ids(PostPageResponse page) {
        return page.content().stream().map(PostSummaryResponse::postId).toList();
    }

    private static Post community(String id, int hour, PostCategory category) {
        return new Post(id, Board.COMMUNITY, new PostContent(category, "제목", "내용", null, null, null, null, null, null),
                "usr_admin", "운영진", new Post.AdminLog("예시 운영진", null, null), false, 0, 0, false, false,
                NOW.plusSeconds(hour * 3600L));
    }

    private static PostBuilder teams(String id, int hour) {
        return new PostBuilder(id, hour);
    }

    private static final class PostBuilder {
        private final String id;
        private final Instant createdAt;
        private PostCategory category = PostCategory.PROJECT;
        private String title = "제목";
        private String body = "내용";
        private LocalDate end = LocalDate.parse("2026-11-20");
        private List<TeamPart> parts = List.of();
        private boolean closed;
        private boolean deleted;
        private long views;

        private PostBuilder(String id, int hour) {
            this.id = id;
            this.createdAt = NOW.plusSeconds(hour * 3600L);
        }

        PostBuilder category(PostCategory value) {
            category = value;
            return this;
        }

        PostBuilder title(String value) {
            title = value;
            return this;
        }

        PostBuilder body(String value) {
            body = value;
            return this;
        }

        PostBuilder ends(String value) {
            end = LocalDate.parse(value);
            return this;
        }

        PostBuilder parts(TeamPart... value) {
            parts = List.of(value);
            return this;
        }

        PostBuilder views(long value) {
            views = value;
            return this;
        }

        PostBuilder closed() {
            closed = true;
            return this;
        }

        PostBuilder deleted() {
            deleted = true;
            return this;
        }

        Post build() {
            PostContent content = new PostContent(category, title, body, LocalDate.parse("2026-10-01"), end, parts, null,
                    null, null);
            return new Post(id, Board.TEAMS, content, WRITER.userId(), WRITER.name(), null, closed, views, 0, false, deleted,
                    createdAt);
        }
    }

    private static QueryBuilder query() {
        return new QueryBuilder();
    }

    private static final class QueryBuilder {
        private PostCategory category;
        private RecruitStatus status;
        private TeamPart part;
        private String keyword;
        private PostSort sort;
        private Integer page;
        private Integer size;

        QueryBuilder category(PostCategory value) {
            category = value;
            return this;
        }

        QueryBuilder status(RecruitStatus value) {
            status = value;
            return this;
        }

        QueryBuilder part(TeamPart value) {
            part = value;
            return this;
        }

        QueryBuilder keyword(String value) {
            keyword = value;
            return this;
        }

        QueryBuilder sort(PostSort value) {
            sort = value;
            return this;
        }

        QueryBuilder size(int value) {
            size = value;
            return this;
        }

        QueryBuilder page(int value) {
            page = value;
            return this;
        }

        PostQuery build() {
            return new PostQuery(Board.TEAMS, category, status, part, keyword, sort, page, size);
        }
    }

    private static RequestBuilder request() {
        return new RequestBuilder();
    }

    private static final class RequestBuilder {
        private Board board = Board.TEAMS;
        private PostCategory category = PostCategory.PROJECT;
        private String title = "제목";
        private String body = "내용";
        private LocalDate start = LocalDate.parse("2026-11-10");
        private LocalDate end = LocalDate.parse("2026-11-20");
        private List<TeamPart> parts;
        private Integer headcount;
        private String contactUrl;
        private List<String> attachments;
        private RecruitStatus status;

        RequestBuilder board(Board value) {
            board = value;
            return this;
        }

        RequestBuilder category(PostCategory value) {
            category = value;
            return this;
        }

        RequestBuilder title(String value) {
            title = value;
            return this;
        }

        RequestBuilder body(String value) {
            body = value;
            return this;
        }

        RequestBuilder period(String from, String to) {
            start = from == null ? null : LocalDate.parse(from);
            end = to == null ? null : LocalDate.parse(to);
            return this;
        }

        RequestBuilder parts(TeamPart... value) {
            parts = List.of(value);
            return this;
        }

        RequestBuilder headcount(int value) {
            headcount = value;
            return this;
        }

        RequestBuilder contactUrl(String value) {
            contactUrl = value;
            return this;
        }

        RequestBuilder attachments(String... value) {
            attachments = List.of(value);
            return this;
        }

        RequestBuilder status(RecruitStatus value) {
            status = value;
            return this;
        }

        PostRequest build() {
            return new PostRequest(board, category, title, body, start, end, parts, headcount, contactUrl, attachments,
                    status);
        }
    }
}
