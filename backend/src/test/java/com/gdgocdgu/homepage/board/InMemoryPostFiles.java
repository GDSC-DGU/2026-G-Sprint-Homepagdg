package com.gdgocdgu.homepage.board;

import java.time.Duration;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** DB와 Cloud Storage 없이 첨부 규칙을 확인할 때 쓰는 저장소. */
class InMemoryPostFiles implements PostFileRepository, PostFileStorage {

    final Map<String, PostFile> files = new LinkedHashMap<>();
    final Map<String, byte[]> contents = new LinkedHashMap<>();
    boolean storageFails;

    @Override
    public void create(PostFile file) {
        files.put(file.fileId(), file);
    }

    @Override
    public Optional<PostFile> findById(String fileId) {
        return Optional.ofNullable(files.get(fileId));
    }

    @Override
    public List<PostFile> findAll(Collection<String> fileIds) {
        return files.values().stream().filter(file -> fileIds.contains(file.fileId())).toList();
    }

    @Override
    public void delete(String fileId) {
        files.remove(fileId);
    }

    @Override
    public void save(PostFile file, byte[] content) {
        if (storageFails) {
            throw new IllegalStateException("저장소에 연결하지 못함");
        }
        contents.put(file.objectPath(), content);
    }

    @Override
    public String downloadUrl(PostFile file, Duration validFor) {
        return "https://storage.example.com/" + file.objectPath() + "?seconds=" + validFor.toSeconds();
    }
}
