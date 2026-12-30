package com.gdgocdgu.homepage.recruit.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import com.gdgocdgu.homepage.common.mail.MailMessage;
import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MailTemplateTextTest {

    @Test
    void 굵게와_목록을_바꾸고_변수를_채운다() {
        MailMessage mail = MailTemplateText.render("a@dgu.ac.kr", "{{ name }}님 안내",
                "**{{name}}님 합격**\n\n- 일시: {{interviewAt}}", MailValues.examples());

        assertThat(mail.subject()).isEqualTo("예시 지원자님 안내");
        assertThat(mail.body()).isEqualTo("예시 지원자님 합격\n\n- 일시: 2027.03.06 (토) 14:00");
        assertThat(mail.htmlBody())
                .isEqualTo("<strong>예시 지원자님 합격</strong><br>\n<br>\n• 일시: 2027.03.06 (토) 14:00");
    }

    @Test
    void 지원자가_적은_값은_서식이나_HTML이나_다른_변수가_되지_않는다() {
        Map<MailVariable, String> values = MailValues.examples();
        values.put(MailVariable.NAME, "<b>$1**x**{{email}}\nBcc: a");

        MailMessage mail = MailTemplateText.render("a@dgu.ac.kr", "{{name}}", "{{name}} & <i>", values);

        assertThat(mail.subject()).isEqualTo("<b>$1**x**{{email}} Bcc: a");
        assertThat(mail.body()).isEqualTo("<b>$1**x**{{email}}\nBcc: a & <i>");
        assertThat(mail.htmlBody()).isEqualTo("&lt;b&gt;$1**x**{{email}}\nBcc: a &amp; &lt;i&gt;");
    }

    @Test
    void 짝이_없는_별표는_그대로_둔다() {
        MailMessage mail = MailTemplateText.render("a@dgu.ac.kr", "제목", "**굵게** 별 **", MailValues.examples());

        assertThat(mail.body()).isEqualTo("굵게 별 **");
        assertThat(mail.htmlBody()).isEqualTo("<strong>굵게</strong> 별 **");
    }

    @Test
    void 닫히지_않은_변수_뒤에_공백이_길어도_바로_끝난다() {
        String text = "{{" + " ".repeat(4900);

        assertTimeoutPreemptively(Duration.ofSeconds(5), () -> {
            assertThat(MailTemplateText.unknownVariables(MailTemplateKey.DOC_PASS, text)).isEmpty();
            assertThat(MailTemplateText.render("a@dgu.ac.kr", "제목", text, MailValues.examples()).body())
                    .isEqualTo(text);
        });
    }

    @Test
    void 면접_변수는_서류_합격에서만_쓸_수_있다() {
        String text = "{{name}} {{interviewAt}} {{ phone }}";

        assertThat(MailTemplateText.unknownVariables(MailTemplateKey.DOC_PASS, text)).containsExactly("{{ phone }}");
        assertThat(MailTemplateText.unknownVariables(MailTemplateKey.FINAL_PASS, text))
                .containsExactly("{{interviewAt}}", "{{ phone }}");
    }
}
