package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.storage.StorageProperties;
import com.google.cloud.storage.BlobInfo;
import com.google.cloud.storage.Storage;
import com.google.cloud.storage.Storage.BlobWriteOption;
import com.google.cloud.storage.Storage.SignUrlOption;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.TimeUnit;
import org.springframework.http.ContentDisposition;
import org.springframework.stereotype.Component;

/** Cloud Storage의 비공개 버킷. 내려받기는 서명 URL로만 된다. */
@Component
class GcsPostFileStorage implements PostFileStorage {

    private final Storage storage;
    private final StorageProperties properties;

    GcsPostFileStorage(Storage storage, StorageProperties properties) {
        this.storage = storage;
        this.properties = properties;
    }

    @Override
    public void save(PostFile file, byte[] content) {
        BlobInfo blob = BlobInfo.newBuilder(properties.bucket(), file.objectPath())
                .setContentType(file.type().contentType())
                // 브라우저가 열지 않고 올린 이름 그대로 내려받게 한다
                .setContentDisposition(ContentDisposition.attachment()
                        .filename(file.fileName(), StandardCharsets.UTF_8).build().toString())
                .setCacheControl("private, max-age=0")
                .build();
        try {
            // 한 번에 보내는 create(blob, bytes)는 Storage 에뮬레이터가 읽지 못해 나눠 보내는 방식(resumable)을 쓴다
            storage.createFrom(blob, new ByteArrayInputStream(content), BlobWriteOption.doesNotExist());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public String downloadUrl(PostFile file, Duration validFor) {
        if (properties.usesEmulator()) {
            // 에뮬레이터에는 서명할 계정이 없다. 가짜 데이터라 주소를 그대로 연다
            return "http://" + properties.emulatorHost() + "/download/storage/v1/b/" + properties.bucket() + "/o/"
                    + URLEncoder.encode(file.objectPath(), StandardCharsets.UTF_8) + "?alt=media";
        }
        // Cloud Run에는 키 파일이 없어 서비스 계정 자신의 signBlob 권한으로 서명한다 (brd-data-model.md 6절)
        return storage.signUrl(BlobInfo.newBuilder(properties.bucket(), file.objectPath()).build(),
                validFor.toSeconds(), TimeUnit.SECONDS, SignUrlOption.withV4Signature()).toString();
    }
}
