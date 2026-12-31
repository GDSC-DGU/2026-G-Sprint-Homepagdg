package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.time.KstTime;
import java.util.Arrays;
import java.util.List;

/** API-RCT-022 응답. 아직 저장하지 않은 템플릿은 넣지 않는다. */
public record MailTemplateListResponse(List<Template> templates, List<Variable> variables) {

    static MailTemplateListResponse of(List<MailTemplate> templates) {
        return new MailTemplateListResponse(
                templates.stream()
                        .map(template -> new Template(template.key(), template.subject(), template.bodyMarkdown(),
                                template.version(), KstTime.format(template.updatedAt())))
                        .toList(),
                Arrays.stream(MailVariable.values())
                        .map(variable -> new Variable(variable.key(), variable.label()))
                        .toList());
    }

    public record Template(MailTemplateKey key, String subject, String bodyMarkdown, int version, String updatedAt) {
    }

    public record Variable(String key, String label) {
    }
}
