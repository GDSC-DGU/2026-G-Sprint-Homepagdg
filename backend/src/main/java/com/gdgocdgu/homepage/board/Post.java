package com.gdgocdgu.homepage.board;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.stream.Stream;

/**
 * 게시글 (Firestore posts/{postId}).
 *
 * @param postId         문서 ID. post_ + 무작위 문자열
 * @param content        작성자가 쓰고 고치는 칸
 * @param authorId       작성한 회원의 userId. 운영진 글이면 게시한 운영진(화면에는 보이지 않는 기록)
 * @param authorName     화면에 보이는 이름. 작성할 때의 이름을 복사해 둔다. 운영진 글은 '운영진'
 * @param adminLog       관리자 페이지에서 쓴 글의 내부 기록. 회원이 쓴 글이면 null
 * @param closedByAuthor 작성자가 종료일 전에 직접 마감했는지 (TEAMS만)
 * @param edited         내용을 고친 적이 있는지. 모집 상태만 바꾼 것은 세지 않는다
 * @param deleted        soft delete 여부. 되돌리는 API는 없다
 */
public record Post(
        String postId,
        Board board,
        PostContent content,
        String authorId,
        String authorName,
        AdminLog adminLog,
        boolean closedByAuthor,
        long viewCount,
        long commentCount,
        boolean edited,
        boolean deleted,
        Instant createdAt) {

    /**
     * 운영진 글을 누가 게시하고 고쳤는지. 관리자 페이지에서만 보인다. 이름은 그때의 이름을 복사해 둔다.
     *
     * @param updatedByName 마지막으로 고친 운영진. 고친 적이 없으면 null
     * @param updatedAt     마지막으로 고친 시각. 고친 적이 없으면 null
     */
    public record AdminLog(String createdByName, String updatedByName, Instant updatedAt) {
    }

    /** 관리자 페이지에서 쓴 글인지. */
    public boolean byAdmin() {
        return adminLog != null;
    }

    /** 마감 기준은 종료일 다음 날 0시(KST). 볼 때마다 정하므로 0시에 상태를 바꿔 저장하는 작업이 필요 없다. TEAMS가 아니면 null. */
    public RecruitStatus recruitStatus(LocalDate today) {
        if (board != Board.TEAMS) {
            return null;
        }
        return closedByAuthor || content.endDate().isBefore(today) ? RecruitStatus.CLOSED : RecruitStatus.RECRUITING;
    }

    /** 회원으로서 쓴 글의 작성자인지. 운영진 글은 관리자 페이지에서만 고치므로 항상 false. */
    public boolean isWrittenBy(String userId) {
        return !byAdmin() && authorId.equals(userId);
    }

    /** 구하는 파트를 고르지 않은 글은 모든 파트를 구하는 글이다. */
    public boolean wants(TeamPart part) {
        return part == null || content.parts().isEmpty() || content.parts().contains(part);
    }

    /** 띄어 쓴 단어가 모두 제목 · 내용 · 작성자 이름 어딘가에 있는지. 대소문자를 구분하지 않는다. 빈 검색어는 전부 일치. */
    public boolean matches(String keyword) {
        return containsWords(keyword, content.title() + "\n" + content.body() + "\n" + authorName);
    }

    static boolean containsWords(String keyword, String text) {
        if (keyword == null || keyword.isBlank()) {
            return true;
        }
        String lower = text.toLowerCase(Locale.ROOT);
        return Stream.of(keyword.strip().toLowerCase(Locale.ROOT).split("\\s+")).allMatch(lower::contains);
    }

    /** 작성자가 고친 결과. 모집 상태만 바뀌었으면 '수정됨'으로 치지 않는다. */
    Post rewrite(PostContent next, boolean closed) {
        return new Post(postId, board, next, authorId, authorName, adminLog, closed, viewCount, commentCount,
                edited || !content.equals(next), deleted, createdAt);
    }

    /** 운영진이 고친 결과. 바뀐 것이 없으면 그대로다. */
    Post rewriteByAdmin(PostContent next, String adminName, Instant now) {
        if (content.equals(next)) {
            return this;
        }
        return new Post(postId, board, next, authorId, authorName, new AdminLog(adminLog.createdByName(), adminName, now),
                closedByAuthor, viewCount, commentCount, true, deleted, createdAt);
    }

    Post delete() {
        return new Post(postId, board, content, authorId, authorName, adminLog, closedByAuthor, viewCount, commentCount,
                edited, true, createdAt);
    }
}
