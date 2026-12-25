package com.gdgocdgu.homepage.common.storage;

import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.google.cloud.NoCredentials;
import com.google.cloud.storage.Storage;
import com.google.cloud.storage.StorageOptions;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Cloud Storage 클라이언트.
 * - local: 에뮬레이터에 연결한다. 인증 정보가 필요 없다.
 * - dev · prod: Cloud Run 서비스 계정(Application Default Credentials)으로 연결한다. 키 파일을 쓰지 않는다.
 * 첫 요청 때 연결하므로, 버킷이 없거나 에뮬레이터가 꺼져 있어도 앱 시작은 막지 않는다.
 */
@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {

    private static final Logger log = LoggerFactory.getLogger(StorageConfig.class);

    @Bean
    Storage storage(StorageProperties properties, FirestoreProperties firestore) {
        StorageOptions.Builder builder = StorageOptions.newBuilder().setProjectId(firestore.projectId());
        if (properties.usesEmulator()) {
            builder.setHost("http://" + properties.emulatorHost()).setCredentials(NoCredentials.getInstance());
            log.info("Cloud Storage: 에뮬레이터 {} (bucket {})", properties.emulatorHost(), properties.bucket());
        } else {
            log.info("Cloud Storage: bucket {}", properties.bucket());
        }
        return builder.build().getService();
    }
}
