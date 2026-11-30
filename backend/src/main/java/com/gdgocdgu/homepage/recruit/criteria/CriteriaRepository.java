package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import java.util.List;

/** 평가 기준 저장소. service는 이 인터페이스만 알고, Firestore 구현은 {@link FirestoreCriteriaRepository}. */
interface CriteriaRepository {

    /**
     * 한 트랜잭션에서 새 기준 버전을 만들고 {@code currentCriteriaVersion}을 올린다. 새 버전 번호를 돌려준다. {@code createdBy}는 저장한 운영진의 userId.
     * 회차가 없으면 NOT_FOUND, 검사 기준 폼(게시본이 있으면 게시본, 없으면 최신 버전)에 없는 문항을 참조하면 VALIDATION_FAILED를 {@code ApiException}으로 던진다.
     */
    int saveNewVersion(String rid, List<CriteriaItem> items, String createdBy);

    /** 삭제되지 않은 지원서 중 {@code scoring.criteriaVersion}이 {@code version}보다 낮은 건수(채점 상태 무관). 문서는 읽지 않는다. */
    long countScoredBefore(String rid, int version);

    /**
     * 회차의 현재 기준 버전을 읽는다(회차 문서 1회 + 버전 문서 1회).
     * 회차가 없으면 "모집 회차를 찾을 수 없습니다." NOT_FOUND, 현재 버전이 없거나 0이면 "평가 기준이 없습니다." NOT_FOUND를
     * {@code ApiException}으로 던진다. 현재 버전은 있는데 문서가 없거나 형식이 깨졌으면 데이터 오류로 보고 {@code IllegalStateException}.
     */
    CriteriaResponse findCurrent(String rid);
}
