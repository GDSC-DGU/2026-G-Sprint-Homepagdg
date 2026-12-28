package com.gdgocdgu.homepage.recruit.mail;

import java.time.Instant;

/** 저장된 템플릿의 최신본 (Firestore mailTemplates/{key}, rct-data-model.md 3-8). */
public record MailTemplate(MailTemplateKey key, String subject, String bodyMarkdown, int version, Instant updatedAt) {
}
