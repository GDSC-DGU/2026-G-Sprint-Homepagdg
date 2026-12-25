package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.function.UnaryOperator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** 게시글 (API-BRD-001 ~ 005). 읽기는 누구나, 쓰기는 로그인한 회원, 수정 · 삭제는 작성자만. */
@Service
public class PostService {

    static final int PAGE_SIZE = 10;
    static final int PINNED_MAX = 3;

    private static final Logger log = LoggerFactory.getLogger(PostService.class);

    /** 최신순. 같은 시각이면 ID 순으로 고정해 페이지 사이 순서가 바뀌지 않게 한다. */
    private static final Comparator<Post> NEWEST_FIRST =
            Comparator.comparing(Post::createdAt, Comparator.reverseOrder()).thenComparing(Post::postId);

    private final PostRepository postRepository;
    private final Clock clock;

    public PostService(PostRepository postRepository, Clock clock) {
        this.postRepository = postRepository;
        this.clock = clock;
    }

    /** API-BRD-001. page는 0부터, 한 페이지 10개. 마지막 페이지를 넘으면 빈 content. */
    public PostPageResponse list(PostQuery query) {
        int page = query.page() == null ? 0 : query.page();
        if (page < 0 || (query.category() != null && !query.category().belongsTo(query.board()))) {
            throw PostContent.invalid();
        }
        LocalDate today = LocalDate.now(clock);
        List<Post> all = postRepository.findAllNotDeleted(query.board());
        List<Post> pinned = pinned(query, all);
        List<Post> matched = all.stream()
                .filter(post -> !pinned.contains(post))
                .filter(post -> query.category() == null || post.content().category() == query.category())
                .filter(post -> query.recruitStatus() == null || post.recruitStatus(today) == query.recruitStatus())
                .filter(post -> post.wants(query.part()))
                .filter(post -> post.matches(query.keyword()))
                .sorted(order(query.sort(), today))
                .toList();
        long recruiting = all.stream().filter(post -> post.recruitStatus(today) == RecruitStatus.RECRUITING).count();
        return PostPageResponse.of(pinned, matched, page, PAGE_SIZE, all.size(), recruiting, today);
    }

    /** 소식의 전체 탭에서만 최신 공지 3개까지 위에 고정한다. 고정한 글은 아래 목록에서 뺀다. */
    private static List<Post> pinned(PostQuery query, List<Post> all) {
        if (query.board() != Board.COMMUNITY || !query.isWholeBoard()) {
            return List.of();
        }
        return all.stream()
                .filter(post -> post.content().category() == PostCategory.NOTICE)
                .sorted(NEWEST_FIRST)
                .limit(PINNED_MAX)
                .toList();
    }

    private static Comparator<Post> order(PostSort sort, LocalDate today) {
        return switch (sort == null ? PostSort.LATEST : sort) {
            case LATEST -> NEWEST_FIRST;
            case VIEWS -> Comparator.comparingLong(Post::viewCount).reversed().thenComparing(NEWEST_FIRST);
            // 모집 중이 아닌 글은 종료일을 null로 보아 모두 뒤에 최신순으로 둔다
            case DEADLINE -> Comparator.comparing(
                            (Post post) -> post.recruitStatus(today) == RecruitStatus.RECRUITING
                                    ? post.content().endDate() : null,
                            Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(NEWEST_FIRST);
        };
    }

    /** API-BRD-002. 들어올 때마다 조회수를 1 올린다(같은 사람도). viewerId는 로그인하지 않았으면 null. */
    public PostDetailResponse get(String postId, String viewerId) {
        Post post = readable(postRepository.findById(postId).orElse(null));
        long viewCount = post.viewCount();
        try {
            postRepository.increaseViewCount(postId);
            viewCount++;
        } catch (IllegalStateException e) {
            // 조회수를 못 올려도 글은 보여 준다
            log.warn("조회수를 올리지 못함: postId={}", postId, e);
        }
        return PostDetailResponse.of(post, viewCount, viewerId, LocalDate.now(clock));
    }

    /** API-BRD-003. 작성자는 로그인한 사람이다. */
    public PostIdResponse create(PostRequest request, AuthenticatedMember author) {
        if (request.board() == null) {
            throw PostContent.invalid();
        }
        PostContent content = PostContent.fromMember(request.board(), request);
        requireNoAttachments(request);
        Post post = new Post(BoardIds.post(), request.board(), content, author.userId(), author.name(),
                false, false, 0, 0, false, false, clock.instant());
        postRepository.create(post);
        return new PostIdResponse(post.postId());
    }

    /** API-BRD-004. 보낸 값으로 모두 바꾼다. 모집 상태는 보냈을 때만 바꾼다. */
    public PostIdResponse update(String postId, PostRequest request, AuthenticatedMember member) {
        LocalDate today = LocalDate.now(clock);
        change(postId, member, post -> {
            PostContent content = PostContent.fromMember(post.board(), request);
            requireNoAttachments(request);
            return post.rewrite(content, closedByAuthor(post, content, request.recruitStatus(), today));
        });
        return new PostIdResponse(postId);
    }

    /** API-BRD-005. 실제로 지우지 않고 삭제 상태로 바꾼다. 댓글은 글과 함께 보이지 않게 된다. */
    public void delete(String postId, AuthenticatedMember member) {
        change(postId, member, Post::delete);
    }

    private void change(String postId, AuthenticatedMember member, UnaryOperator<Post> change) {
        postRepository.update(postId, post -> {
            if (!readable(post).isWrittenBy(member.userId())) {
                throw new ApiException(BoardErrorCode.NOT_AUTHOR);
            }
            return change.apply(post);
        }, member.userId(), clock.instant()).orElseThrow(PostService::notFound);
    }

    /**
     * 작성자가 직접 마감한 글로 남길지.
     * 종료일이 지나 저절로 마감된 글에 CLOSED를 그대로 보내면서 종료일만 늘리면 다시 모집 중이 된다(직접 마감한 적이 없으므로).
     */
    private static boolean closedByAuthor(Post post, PostContent next, RecruitStatus requested, LocalDate today) {
        if (post.board() != Board.TEAMS || requested == null) {
            return post.closedByAuthor();
        }
        if (requested == RecruitStatus.RECRUITING) {
            if (next.endDate().isBefore(today)) {
                throw new ApiException(BoardErrorCode.RECRUIT_PERIOD_ENDED);
            }
            return false;
        }
        return post.closedByAuthor() || post.recruitStatus(today) == RecruitStatus.RECRUITING;
    }

    /** 첨부 업로드(BRD-009)가 생기기 전이라 어떤 첨부 ID도 있을 수 없다. */
    private static void requireNoAttachments(PostRequest request) {
        if (request.attachmentIds() != null && !request.attachmentIds().isEmpty()) {
            throw new ApiException(BoardErrorCode.INVALID_ATTACHMENT);
        }
    }

    /** 볼 수 있는 글이면 그대로 돌려준다. 없으면 404, 삭제됐으면 410. */
    static Post readable(Post post) {
        if (post == null) {
            throw notFound();
        }
        if (post.deleted()) {
            throw new ApiException(BoardErrorCode.POST_DELETED);
        }
        return post;
    }

    private static ApiException notFound() {
        return new ApiException(CommonErrorCode.NOT_FOUND, "게시글을 찾을 수 없습니다.");
    }
}
