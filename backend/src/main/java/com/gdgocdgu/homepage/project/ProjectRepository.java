package com.gdgocdgu.homepage.project;

import java.util.List;
import java.util.Optional;

/** 프로젝트 저장소. service는 이 인터페이스만 안다. */
public interface ProjectRepository {

    /**
     * 공개 화면 후보: isPublic == true 이고 deleted == false 인 프로젝트 전부. 순서는 보장하지 않는다.
     * 동아리 프로젝트는 많아야 수백 건이라 전부 읽고, keyword 검색 · 정렬 · 페이지는 service가 한다
     * (Firestore에 부분 문자열 검색이 없음).
     */
    List<Project> findAllPublic();

    /** 관리자 목록(PRJ-003) 후보: deleted == false 인 프로젝트 전부(공개 · 비공개 모두). 순서는 보장하지 않는다. */
    List<Project> findAllNotDeleted();

    /** 공개 여부 · 삭제 여부와 관계없이 ID로 찾는다. 보여 줄지는 service가 판단한다. */
    Optional<Project> findById(String projectId);
}
