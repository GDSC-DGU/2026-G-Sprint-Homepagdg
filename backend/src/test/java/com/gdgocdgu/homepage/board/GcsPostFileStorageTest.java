package com.gdgocdgu.homepage.board;

import static org.assertj.core.api.Assertions.assertThat;

import com.gdgocdgu.homepage.common.storage.StorageProperties;
import com.google.auth.oauth2.ServiceAccountCredentials;
import com.google.cloud.NoCredentials;
import com.google.cloud.storage.Storage;
import com.google.cloud.storage.StorageOptions;
import java.net.URI;
import java.security.KeyPairGenerator;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** 내려받기 주소의 모양. 저장소에 연결하지 않는다. 서명 키는 테스트할 때 만들어 쓰고 버린다. */
class GcsPostFileStorageTest {

    private static final PostFile FILE = new PostFile("file_1a2b3c", "모집안내.pdf", PostFileType.PDF, 10, "usr_a", "post_1",
            Instant.EPOCH);

    @Test
    void 실제_저장소는_그_파일만_정한_시간_동안_열리는_서명_주소를_준다() throws Exception {
        Storage storage = StorageOptions.newBuilder().setProjectId("demo-gdgoc")
                .setCredentials(ServiceAccountCredentials.newBuilder()
                        .setClientEmail("backend@example.com")
                        .setPrivateKey(KeyPairGenerator.getInstance("RSA").generateKeyPair().getPrivate())
                        .build())
                .build().getService();

        URI url = URI.create(new GcsPostFileStorage(storage, new StorageProperties("demo-files", ""))
                .downloadUrl(FILE, Duration.ofMinutes(5)));

        assertThat(url.getScheme()).isEqualTo("https");
        assertThat(url.getHost()).isEqualTo("storage.googleapis.com");
        assertThat(url.getPath()).isEqualTo("/demo-files/posts/file_1a2b3c");
        assertThat(url.getQuery()).contains("X-Goog-Expires=300", "X-Goog-Algorithm=GOOG4-RSA-SHA256", "X-Goog-Signature=");
    }

    @Test
    void 에뮬레이터는_서명_없이_연다() {
        Storage storage = StorageOptions.newBuilder().setProjectId("demo-gdgoc")
                .setCredentials(NoCredentials.getInstance()).build().getService();

        assertThat(new GcsPostFileStorage(storage, new StorageProperties("demo-files", "localhost:9199"))
                .downloadUrl(FILE, Duration.ofMinutes(5)))
                .isEqualTo("http://localhost:9199/download/storage/v1/b/demo-files/o/posts%2Ffile_1a2b3c?alt=media");
    }
}
