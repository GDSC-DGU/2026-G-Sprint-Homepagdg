package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.mail.MailMessage;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.UnaryOperator;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.web.util.HtmlUtils;

/**
 * 템플릿 글을 메일로 바꾼다. 서식은 관리자 화면 미리보기와 같은 두 가지뿐이다: **굵게**, "- " 목록.
 * 서식은 템플릿에서만 읽고 변수 값은 글자 그대로 넣는다(지원자가 적은 값이 서식이나 HTML이 되지 않게).
 */
final class MailTemplateText {

    /** 이름 앞뒤 공백은 꺼낸 뒤에 지운다. 정규식에서 함께 맞추면 긴 공백에서 검사 시간이 세제곱으로 늘어난다. */
    private static final Pattern VARIABLE = Pattern.compile("\\{\\{([^{}]*+)}}");
    private static final Pattern BOLD = Pattern.compile("\\*\\*(.*?)\\*\\*");

    private MailTemplateText() {
    }

    /** 그 템플릿에서 쓸 수 없는 변수. 적힌 모양 그대로 돌려준다. 예: {{phone}} */
    static Set<String> unknownVariables(MailTemplateKey key, String text) {
        Set<String> unknown = new LinkedHashSet<>();
        Matcher matcher = VARIABLE.matcher(text);
        while (matcher.find()) {
            MailVariable variable = variable(matcher.group(1));
            if (variable == null || !variable.usableIn(key)) {
                unknown.add(matcher.group());
            }
        }
        return unknown;
    }

    static MailMessage render(String recipient, String subject, String bodyMarkdown,
            Map<MailVariable, String> values) {
        List<String> lines = bodyMarkdown.lines().toList();
        String text = lines.stream()
                .map(line -> fill(BOLD.matcher(line).replaceAll("$1"), values, UnaryOperator.identity()))
                .collect(Collectors.joining("\n"));
        String html = lines.stream()
                .map(line -> line.startsWith("- ") ? "• " + line.substring(2) : line)
                .map(line -> BOLD.matcher(escape(line)).replaceAll("<strong>$1</strong>"))
                .map(line -> fill(line, values, MailTemplateText::escape))
                .collect(Collectors.joining("<br>\n"));
        // 제목에 줄바꿈이 섞이면 메일을 만들 수 없다.
        String title = fill(subject, values, value -> value.replaceAll("\\p{Cntrl}+", " "));
        return new MailMessage(recipient, title, text, html);
    }

    private static String fill(String template, Map<MailVariable, String> values, UnaryOperator<String> convert) {
        return VARIABLE.matcher(template).replaceAll(match -> {
            MailVariable variable = variable(match.group(1));
            String value = variable == null ? null : values.get(variable);
            return Matcher.quoteReplacement(value == null ? match.group() : convert.apply(value));
        });
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text, "UTF-8");
    }

    private static MailVariable variable(String name) {
        String key = name.strip();
        for (MailVariable variable : MailVariable.values()) {
            if (variable.key().equals(key)) {
                return variable;
            }
        }
        return null;
    }
}
