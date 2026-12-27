package com.gdgocdgu.homepage.board;

import java.time.Duration;

/** 첨부파일 본문을 두는 곳. service는 이 인터페이스만 안다. */
public interface PostFileStorage {

    void save(PostFile file, byte[] content);

    /** 그 시간 동안만 열리는 내려받기 주소. 누구나 열 수 있으므로 볼 수 있는 파일인지 먼저 확인한다. */
    String downloadUrl(PostFile file, Duration validFor);
}
