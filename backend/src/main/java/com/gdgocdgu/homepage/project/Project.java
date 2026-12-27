package com.gdgocdgu.homepage.project;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;

/**
 * 프로젝트 (Firestore projects/{projectId}).
 *
 * @param projectId 문서 ID. prj_ + 무작위 문자열
 * @param cohort    기수. "4", "4.5"처럼 문자열
 * @param members   참여자 표시 이름
 * @param isPublic  공개 화면(PRJ-001 · 002)에 보일지 운영진이 정한 값
 * @param deleted   soft delete 여부
 * @param createdBy 등록한 운영진의 userId. 등록(PRJ-006) 전 데이터는 null
 * @param updatedAt 마지막 수정 시각. 없으면 null
 * @param updatedBy 마지막으로 수정한 운영진의 userId. 없으면 null
 */
public record Project(
        String projectId,
        String title,
        String summary,
        String description,
        String cohort,
        List<String> members,
        List<Link> links,
        boolean isPublic,
        boolean deleted,
        Instant createdAt,
        String createdBy,
        Instant updatedAt,
        String updatedBy) {

    /**
     * 목록 정렬(공개 · 관리자 공통): 최신 등록순. createdAt이 같으면 ID 순으로 고정해 페이지 사이 순서가 바뀌지 않게 한다.
     * createdAt이 없으면 맨 뒤.
     */
    static final Comparator<Project> NEWEST_FIRST =
            Comparator.comparing(Project::createdAt, Comparator.nullsLast(Comparator.reverseOrder()))
                    .thenComparing(Project::projectId);

    /** 외부 링크 (GitHub, 배포 주소 등). */
    public record Link(String label, String url) {
    }

    public Project {
        members = members == null ? List.of() : List.copyOf(members);
        links = links == null ? List.of() : List.copyOf(links);
    }

    /** 공개 목록 · 상세에 보여 줄 수 있는지. 비공개이거나 삭제된 프로젝트는 숨긴다. */
    public boolean isVisibleToPublic() {
        return isPublic && !deleted;
    }

    /** keyword가 제목 또는 요약에 들어 있는지. 대소문자를 구분하지 않는다. 빈 keyword는 전부 일치. */
    public boolean matches(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return true;
        }
        String k = keyword.strip().toLowerCase();
        return contains(title, k) || contains(summary, k);
    }

    private static boolean contains(String text, String lowerKeyword) {
        return text != null && text.toLowerCase().contains(lowerKeyword);
    }
}
