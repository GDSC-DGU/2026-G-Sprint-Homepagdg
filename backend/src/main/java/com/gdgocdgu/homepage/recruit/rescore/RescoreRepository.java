package com.gdgocdgu.homepage.recruit.rescore;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;

/** 재채점 요청 저장소. 메서드 하나가 Firestore 트랜잭션 하나다. */
interface RescoreRepository {

    /**
     * 지원서를 현재 평가 기준 버전의 PENDING으로 되돌리고 이력을 남긴 뒤 그 버전을 돌려준다.
     * 지원서가 없거나 삭제됐으면 NOT_FOUND, 서류 전형이 확정됐으면 STAGE_CONFIRMED, 기준이 없으면 CRITERIA_NOT_READY,
     * 현재 버전으로 이미 PENDING · RUNNING이면 SCORING_IN_PROGRESS를 {@code ApiException}으로 던진다.
     * 채점해도 반드시 실패할 지원서는 기존 점수를 그대로 두고 CRITERIA_QUESTION_MISMATCH(지원서의 폼에 기준의 문항이 없음) 또는
     * RESCORE_NOT_POSSIBLE을 던진다.
     * 읽은 문서의 필드 타입이 깨져 있으면(진행 중 판단에 쓰는 scoring 필드는 제외) {@code IllegalStateException}.
     */
    int requestRescore(String aid, AuthenticatedMember actor);
}
