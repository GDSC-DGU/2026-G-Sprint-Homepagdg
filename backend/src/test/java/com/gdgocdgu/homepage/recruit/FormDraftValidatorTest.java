package com.gdgocdgu.homepage.recruit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.recruit.FormDraftRequest.Question;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** DB 없이 초안 문항 검사와 다듬기 규칙만 확인한다 (API-RCT-010). */
class FormDraftValidatorTest {

    static Question text(String id, String type, Integer maxLength) {
        return new Question(id, type, "제목", null, true, maxLength, null, null);
    }

    static Question choice(String... options) {
        return new Question("q1", "SINGLE_CHOICE", "제목", null, true, null, List.of(options), null);
    }

    static List<FormQuestion> validate(Question... questions) {
        return FormDraftValidator.validate(new FormDraftRequest(List.of(questions)));
    }

    static void assertInvalid(FormDraftRequest request) {
        assertThatThrownBy(() -> FormDraftValidator.validate(request))
                .isInstanceOf(ApiException.class)
                .hasMessage("문항 설정이 올바르지 않습니다.")
                .extracting(e -> ((ApiException) e).getErrorCode())
                .isEqualTo(CommonErrorCode.VALIDATION_FAILED);
    }

    static void assertInvalid(Question... questions) {
        assertInvalid(new FormDraftRequest(List.of(questions)));
    }

    @Test
    void 공백을_지우고_타입에_맞지_않는_값은_비운다() {
        List<FormQuestion> questions = validate(
                new Question("q1", "LONG_TEXT", " 지원 동기 ", " ", true, 500, List.of("남은 값"), List.of("BE")),
                new Question("q2", "MULTI_CHOICE", "관심 분야", " 여러 개 ", false, 100, List.of(" 웹 ", "서버"), null));

        assertThat(questions).containsExactly(
                new FormQuestion("q1", QuestionType.LONG_TEXT, "지원 동기", null, true, 500, List.of(), List.of("BE")),
                new FormQuestion("q2", QuestionType.MULTI_CHOICE, "관심 분야", "여러 개", false, null,
                        List.of("웹", "서버"), List.of()));
    }

    @ParameterizedTest
    @CsvSource({"SHORT_TEXT,100", "LONG_TEXT,1000", "URL,2048"})
    void maxLength는_타입별_상한까지_허용하고_없으면_상한을_저장한다(String type, int cap) {
        assertThat(validate(text("q1", type, cap)).getFirst().maxLength()).isEqualTo(cap);
        assertThat(validate(text("q1", type, null)).getFirst().maxLength()).isEqualTo(cap);
        assertInvalid(text("q1", type, cap + 1));
        assertInvalid(text("q1", type, 0));
    }

    @Test
    void 선택형은_서로_다른_선택지가_2개에서_10개_있어야_한다() {
        assertInvalid(new Question("q1", "SINGLE_CHOICE", "제목", null, true, null, null, null));
        assertInvalid(choice("A"));
        assertInvalid(choice("A", " "));
        assertInvalid(choice("A", " A "));
        assertInvalid(choice("A", "가".repeat(51)));
        assertInvalid(choice(IntStream.rangeClosed(1, 11).mapToObj(String::valueOf).toArray(String[]::new)));
        assertThat(validate(choice("A", "가".repeat(50)))).hasSize(1);
    }

    @Test
    void 문항_ID_중복과_빈_값과_모르는_타입은_거절한다() {
        assertInvalid(text("q1", "SHORT_TEXT", null), text("q1", "URL", null));
        assertInvalid(text(" ", "SHORT_TEXT", null));
        assertInvalid(text("q1", "FILE", null));
        assertInvalid(text("q1", null, null));
        assertInvalid(new Question("q1", "URL", " ", null, true, null, null, null));
        assertInvalid(new Question("q1", "URL", "가".repeat(201), null, true, null, null, null));
        assertInvalid(new Question("q1", "URL", "제목", "가".repeat(501), true, null, null, null));
        assertInvalid(new Question("q1", "URL", "제목", null, null, null, null, null));
        assertInvalid(new Question("q1", "URL", "제목", null, true, null, null, List.of("BE", "BE")));
    }

    @Test
    void 초안은_비어_있어도_되지만_문항은_50개까지다() {
        assertThat(FormDraftValidator.validate(new FormDraftRequest(List.of()))).isEmpty();
        assertInvalid((FormDraftRequest) null);
        assertInvalid(new FormDraftRequest(null));
        List<Question> many = new ArrayList<>();
        for (int i = 0; i < 51; i++) {
            many.add(text("q" + i, "SHORT_TEXT", null));
        }
        assertInvalid(new FormDraftRequest(many));
    }

    @Test
    void 회차에_없는_트랙_전용_문항은_거절한다() {
        List<FormQuestion> questions = validate(
                new Question("q1", "URL", "제목", null, true, null, null, List.of("BE")));

        FormDraftValidator.checkTracks(questions, List.of("BE", "FE"));
        assertThatThrownBy(() -> FormDraftValidator.checkTracks(questions, List.of("FE")))
                .isInstanceOf(ApiException.class)
                .hasMessage("문항 설정이 올바르지 않습니다.");
    }
}
