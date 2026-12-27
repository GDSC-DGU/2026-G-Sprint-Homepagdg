package com.gdgocdgu.homepage.board;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * 첨부파일 정보 저장소. 글에 붙이고 떼는 일은 글 저장과 한 트랜잭션이어야 해서 {@link PostRepository}가 한다.
 */
public interface PostFileRepository {

    void create(PostFile file);

    Optional<PostFile> findById(String fileId);

    /** 있는 것만 준다. 순서는 보장하지 않는다. */
    List<PostFile> findAll(Collection<String> fileIds);

    void delete(String fileId);
}
