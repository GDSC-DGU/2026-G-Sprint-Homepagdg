package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.time.KstTime;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** 첨부파일 규칙(형식 · 크기 · 이름 · 내려받기). 이름은 모두 가짜 값. */
class PostFileServiceTest {

    static final byte[] PDF = "%PDF-1.7 예시".getBytes(StandardCharsets.UTF_8);
    static final byte[] JPG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1};
    static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n', 1};

    private static final Instant NOW = Instant.parse("2026-11-08T09:30:00Z");
    private static final AuthenticatedMember MEMBER = new AuthenticatedMember("usr_a", "예시 회원", "GENERAL");

    private final InMemoryPostFiles files = new InMemoryPostFiles();
    private final PostFileService service = new PostFileService(files, files, Clock.fixed(NOW, KstTime.ZONE));

    @Test
    void 올린_파일은_아직_어느_글에도_연결되지_않고_경로에_이름을_넣지_않는다() {
        AttachmentResponse uploaded = service.upload("모집안내.pdf", PDF, MEMBER);

        assertThat(uploaded).isEqualTo(new AttachmentResponse(uploaded.fileId(), "모집안내.pdf", PDF.length));
        assertThat(uploaded.fileId()).matches("file_[0-9a-z]{12}");
        assertThat(files.files.get(uploaded.fileId())).isEqualTo(new PostFile(uploaded.fileId(), "모집안내.pdf",
                PostFileType.PDF, PDF.length, "usr_a", null, NOW));
        assertThat(files.contents).containsOnlyKeys("posts/" + uploaded.fileId());
    }

    @Test
    void 확장자와_본문이_같은_형식일_때만_받는다() {
        assertThat(service.upload("a.JPEG", JPG, MEMBER).fileName()).isEqualTo("a.JPEG");
        assertThat(service.upload("a.png", PNG, MEMBER).size()).isEqualTo(PNG.length);

        assertInvalid(() -> service.upload("a.png", JPG, MEMBER));
        assertInvalid(() -> service.upload("a.exe", PDF, MEMBER));
        assertInvalid(() -> service.upload("a.pdf", "<html>".getBytes(StandardCharsets.UTF_8), MEMBER));
        assertInvalid(() -> service.upload("a.pdf", new byte[0], MEMBER));
        assertThat(files.files).hasSize(2);
    }

    @Test
    void 딱_10MB까지_받는다() {
        int max = (int) PostFileService.MAX_BYTES;
        assertThat(service.upload("a.pdf", Arrays.copyOf(PDF, max), MEMBER).size()).isEqualTo(max);
        assertInvalid(() -> service.upload("a.pdf", Arrays.copyOf(PDF, max + 1), MEMBER));
    }

    @ParameterizedTest
    @CsvSource({
            "'C:\\fakepath\\계획.pdf', 계획.pdf",
            "../../etc/계획.pdf, 계획.pdf",
            "'\u1100\u1168\u1112\u116c\u11a8.pdf', 계획.pdf", // 맥이 보내는 풀어진 자모
            "'계획\u202Eexe.pdf', 계획exe.pdf",
            "'  계획 \u0007.pdf ', '계획 .pdf'",
    })
    void 이름에서_경로와_보이지_않는_글자를_뺀다(String sent, String saved) {
        assertThat(service.upload(sent, PDF, MEMBER).fileName()).isEqualTo(saved);
    }

    @Test
    void 긴_이름은_확장자를_남기고_자른다() {
        String name = service.upload("가".repeat(300) + ".pdf", PDF, MEMBER).fileName();
        assertThat(name).hasSize(200).endsWith("가.pdf");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "pdf", ".pdf", "계획", "폴더/"})
    void 이름이나_확장자가_없으면_거절한다(String name) {
        assertInvalid(() -> service.upload(name, PDF, MEMBER));
        assertInvalid(() -> service.upload(null, PDF, MEMBER));
    }

    @Test
    void 저장소에_올리지_못하면_기록도_남기지_않는다() {
        files.storageFails = true;
        assertThatThrownBy(() -> service.upload("a.pdf", PDF, MEMBER)).isInstanceOf(IllegalStateException.class);
        assertThat(files.files).isEmpty();
    }

    @Test
    void 글에_연결된_파일만_5분짜리_주소를_준다() {
        String id = service.upload("a.pdf", PDF, MEMBER).fileId();
        assertCode(BoardErrorCode.FILE_NOT_FOUND, () -> service.download(id));
        assertCode(BoardErrorCode.FILE_NOT_FOUND, () -> service.download("file_none"));

        PostFile file = files.files.get(id);
        files.create(new PostFile(id, file.fileName(), file.type(), file.size(), file.uploadedBy(), "post_1", NOW));
        assertThat(service.download(id)).isEqualTo(new FileDownloadResponse(
                "https://storage.example.com/posts/" + id + "?seconds=300", "2026-11-08T18:35:00+09:00"));
    }

    private static void assertInvalid(ThrowingCallable call) {
        assertCode(BoardErrorCode.INVALID_FILE, call);
    }

    private static void assertCode(BoardErrorCode expected, ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getErrorCode()).isEqualTo(expected));
    }
}
