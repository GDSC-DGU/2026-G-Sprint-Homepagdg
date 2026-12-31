package com.gdgocdgu.homepage.recruit.mail;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** 결과 메일 템플릿 저장소 (RCT-022 · 023 · 034). */
public interface MailTemplateRepository {

    /** 저장한 적 있는 템플릿만, 정해진 순서로 돌려준다. */
    List<MailTemplate> findAll();

    Optional<MailTemplate> find(MailTemplateKey key);

    /** 새 버전을 남기고 최신본을 바꾼다. @return 새 버전 번호 */
    int save(MailTemplateKey key, String subject, String bodyMarkdown, String actorId, Instant now);

    /** 테스트 메일을 받을 운영진 계정의 이메일. 없으면 비어 있다. */
    Optional<String> findMemberEmail(String userId);
}
