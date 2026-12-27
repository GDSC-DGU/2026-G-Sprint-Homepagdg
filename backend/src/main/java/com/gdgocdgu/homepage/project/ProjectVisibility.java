package com.gdgocdgu.homepage.project;

/** 관리자 목록(PRJ-003)의 공개 여부 필터. 기본 ALL. */
public enum ProjectVisibility {
    ALL,
    PUBLIC,
    PRIVATE;

    boolean matches(Project project) {
        return switch (this) {
            case ALL -> true;
            case PUBLIC -> project.isPublic();
            case PRIVATE -> !project.isPublic();
        };
    }
}
