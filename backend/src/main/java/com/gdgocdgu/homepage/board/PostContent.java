package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.stream.Stream;

/**
 * 게시글에서 작성자가 쓰는 칸. 등록과 수정이 같은 검사를 쓴다(회원 BRD-003 · 004, 운영진 BRD-015 · 017).
 * 길이는 화면에 맞춰 UTF-8 바이트로 센다(한글 한 글자 3byte).
 *
 * @param startDate  TEAMS는 모집 기간(필수), COMMUNITY는 운영진이 쓴 세션 · 행사의 기간. 그 밖에는 null
 * @param parts      구하는 파트(TEAMS). 비면 모든 파트
 * @param headcount  모집 인원(TEAMS). 정하지 않았으면 null
 * @param contactUrl 연락 링크(TEAMS). 없으면 null
 * @param attachmentIds 첨부파일 ID. 최대 2개, 보낸 순서 그대로. 붙일 수 있는 파일인지는 저장할 때 확인한다
 */
public record PostContent(
        PostCategory category,
        String title,
        String body,
        LocalDate startDate,
        LocalDate endDate,
        List<TeamPart> parts,
        Integer headcount,
        String contactUrl,
        List<String> attachmentIds) {

    static final int TITLE_MAX_BYTES = 300;
    static final int BODY_MAX_BYTES = 3000;
    static final int CONTACT_URL_MAX_BYTES = 500;
    static final int HEADCOUNT_MAX = 20;
    static final int ATTACHMENT_MAX = 2;

    public PostContent {
        parts = inOrder(parts);
        attachmentIds = attachmentIds == null ? List.of() : List.copyOf(attachmentIds);
    }

    /** 회원이 보낸 값을 검사해 만든다. COMMUNITY 글에는 모집 칸(기간 · 파트 · 인원 · 연락 링크)을 저장하지 않는다. */
    static PostContent fromMember(Board board, PostRequest request) {
        PostCategory category = request.category();
        if (category == null || !category.belongsTo(board)) {
            throw invalid();
        }
        if (category.adminOnly()) {
            throw new ApiException(BoardErrorCode.ADMIN_ONLY_CATEGORY);
        }
        String title = text(request.title(), TITLE_MAX_BYTES);
        String body = text(request.content(), BODY_MAX_BYTES);
        List<String> attachmentIds = attachmentIds(request.attachmentIds());
        if (board == Board.COMMUNITY) {
            return new PostContent(category, title, body, null, null, List.of(), null, null, attachmentIds);
        }

        LocalDate start = request.startDate();
        LocalDate end = request.endDate();
        Integer headcount = request.headcount();
        if (start == null || end == null || end.isBefore(start)
                || (headcount != null && (headcount < 1 || headcount > HEADCOUNT_MAX))) {
            throw invalid();
        }
        return new PostContent(category, title, body, start, end, request.parts(), headcount,
                contactUrl(request.contactUrl()), attachmentIds);
    }

    /** 운영진이 소식에 보낸 값을 검사해 만든다. 기간은 세션 · 행사에만 저장한다. */
    static PostContent fromAdmin(AdminPostRequest request) {
        PostCategory category = request.category();
        if (category == null || !category.belongsTo(Board.COMMUNITY)) {
            throw invalid();
        }
        String title = text(request.title(), TITLE_MAX_BYTES);
        String body = text(request.content(), BODY_MAX_BYTES);
        List<String> attachmentIds = attachmentIds(request.attachmentIds());
        if (!category.needsPeriod()) {
            return new PostContent(category, title, body, null, null, List.of(), null, null, attachmentIds);
        }

        LocalDate start = request.startDate();
        LocalDate end = request.endDate();
        if (start == null || end == null) {
            throw new ApiException(BoardErrorCode.PERIOD_REQUIRED);
        }
        if (end.isBefore(start)) {
            throw invalid();
        }
        return new PostContent(category, title, body, start, end, List.of(), null, null, attachmentIds);
    }

    /** 앞뒤 빈칸을 뗀 글. 비었거나 maxBytes를 넘으면 VALIDATION_FAILED. */
    static String text(String value, int maxBytes) {
        String stripped = value == null ? "" : value.strip();
        if (stripped.isEmpty() || stripped.getBytes(StandardCharsets.UTF_8).length > maxBytes) {
            throw invalid();
        }
        return stripped;
    }

    /** http(s) 주소만 받는다. 화면에서 그대로 링크가 되므로 javascript: 같은 주소와 계정 정보가 든 주소는 거절한다. */
    private static String contactUrl(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String url = text(value, CONTACT_URL_MAX_BYTES);
        try {
            URI uri = new URI(url);
            boolean web = "https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme());
            if (web && uri.getHost() != null && uri.getHost().contains(".") && uri.getUserInfo() == null) {
                return url;
            }
        } catch (URISyntaxException e) {
            // 아래에서 함께 거절한다
        }
        throw invalid();
    }

    private static List<String> attachmentIds(List<String> ids) {
        if (ids == null) {
            return List.of();
        }
        if (ids.size() > ATTACHMENT_MAX || ids.stream().anyMatch(Objects::isNull)
                || ids.stream().distinct().count() != ids.size()) {
            throw new ApiException(BoardErrorCode.INVALID_ATTACHMENT);
        }
        return ids;
    }

    /** 겹친 파트를 하나로 하고 정한 순서로 둔다. 순서만 바꿔 저장한 것이 '수정됨'이 되지 않는다. */
    private static List<TeamPart> inOrder(List<TeamPart> parts) {
        return parts == null ? List.of() : Stream.of(TeamPart.values()).filter(parts::contains).toList();
    }

    static ApiException invalid() {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, "입력 값을 확인해주세요.");
    }
}
