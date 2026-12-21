package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Instant;
import java.util.List;

/** 운영진 지원폼 저장소 (RCT-009 ~ 011). 쓰기 메서드 하나가 트랜잭션 하나다. */
public interface FormAdminRepository {

    /** {@code version}이 null이면 가장 최근 버전. 회차나 폼이 없으면 NOT_FOUND. */
    FormAdminResponse find(String rid, Integer version);

    /**
     * 최신 버전이 초안이면 덮어쓰고, 게시본이거나 폼이 없으면 새 버전을 만든다. 저장한 버전을 돌려준다.
     * 회차가 없으면 NOT_FOUND, 회차에 없는 트랙을 가리키면 VALIDATION_FAILED.
     */
    int saveDraft(String rid, List<FormQuestion> questions, AuthenticatedMember member, Instant now);

    /**
     * 버전을 게시본으로 바꾸고 회차의 {@code publishedFormVersion}을 맞춘다. 이미 게시 중인 버전이면 아무것도 바꾸지 않는다.
     * 회차나 버전이 없으면 NOT_FOUND, 평가 기준이 없으면 CRITERIA_NOT_READY,
     * 현재 기준이 이 폼에 없는 문항을 쓰면 CRITERIA_QUESTION_MISMATCH.
     */
    void publish(String rid, int version, String actorId, Instant now);
}
