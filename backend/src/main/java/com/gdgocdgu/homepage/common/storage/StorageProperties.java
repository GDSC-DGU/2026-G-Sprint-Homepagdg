package com.gdgocdgu.homepage.common.storage;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Cloud Storage 연결 설정 (application-{profile}.yml 의 app.storage).
 *
 * @param bucket       파일을 두는 비공개 버킷
 * @param emulatorHost 에뮬레이터 주소(host:port). 비어 있으면 실제 Cloud Storage에 ADC로 연결한다
 */
@Validated
@ConfigurationProperties("app.storage")
public record StorageProperties(@NotBlank String bucket, String emulatorHost) {

    public boolean usesEmulator() {
        return emulatorHost != null && !emulatorHost.isBlank();
    }
}
