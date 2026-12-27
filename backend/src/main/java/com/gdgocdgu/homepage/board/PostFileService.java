package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.time.KstTime;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/** 첨부파일 (API-BRD-009 · 010). 올리기는 로그인한 회원, 내려받기는 누구나. */
@Service
public class PostFileService {

    static final long MAX_BYTES = 10 * 1024 * 1024;
    static final Duration URL_LIFETIME = Duration.ofMinutes(5);
    private static final int NAME_MAX_LENGTH = 200;

    private static final Logger log = LoggerFactory.getLogger(PostFileService.class);

    private final PostFileRepository fileRepository;
    private final PostFileStorage storage;
    private final Clock clock;

    public PostFileService(PostFileRepository fileRepository, PostFileStorage storage, Clock clock) {
        this.fileRepository = fileRepository;
        this.storage = storage;
        this.clock = clock;
    }

    /** API-BRD-009. 올린 직후에는 어느 글에도 연결되지 않은 상태다. 글을 저장할 때 연결된다. */
    public AttachmentResponse upload(String originalName, byte[] content, AuthenticatedMember member) {
        String fileName = clean(originalName);
        if (content.length > MAX_BYTES) {
            throw new ApiException(BoardErrorCode.INVALID_FILE);
        }
        PostFileType type = PostFileType.of(fileName, content)
                .orElseThrow(() -> new ApiException(BoardErrorCode.INVALID_FILE));
        PostFile file = new PostFile(BoardIds.file(), fileName, type, content.length, member.userId(), null,
                clock.instant());
        // 기록을 먼저 남긴다: 본문만 남으면 지울 때가 된 것을 알 수 없다
        fileRepository.create(file);
        try {
            storage.save(file, content);
        } catch (RuntimeException e) {
            forget(file);
            throw e;
        }
        return AttachmentResponse.of(file);
    }

    /** API-BRD-010. 글에 연결된 파일만 연다. 글이 삭제되면 연결도 끊기므로 함께 열 수 없게 된다. */
    public FileDownloadResponse download(String fileId) {
        PostFile file = fileRepository.findById(fileId)
                .filter(found -> found.postId() != null)
                .orElseThrow(() -> new ApiException(BoardErrorCode.FILE_NOT_FOUND));
        return new FileDownloadResponse(storage.downloadUrl(file, URL_LIFETIME),
                KstTime.format(clock.instant().plus(URL_LIFETIME)));
    }

    /** 글마다 보여 줄 첨부. 글쓴이가 정한 순서를 지킨다. 한 번에 모아 읽는다. */
    Map<String, List<AttachmentResponse>> attachmentsOf(List<Post> posts) {
        List<String> ids = posts.stream().flatMap(post -> post.content().attachmentIds().stream()).toList();
        Map<String, AttachmentResponse> files = ids.isEmpty() ? Map.of() : fileRepository.findAll(ids).stream()
                .map(AttachmentResponse::of)
                .collect(Collectors.toMap(AttachmentResponse::fileId, Function.identity()));
        Map<String, List<AttachmentResponse>> byPost = new LinkedHashMap<>();
        for (Post post : posts) {
            byPost.put(post.postId(),
                    post.content().attachmentIds().stream().map(files::get).filter(Objects::nonNull).toList());
        }
        return byPost;
    }

    List<AttachmentResponse> attachmentsOf(Post post) {
        return attachmentsOf(List.of(post)).get(post.postId());
    }

    /**
     * 화면과 내려받기에 쓸 이름. 맥에서 올린 한글의 풀어진 자모를 합치고, 경로와 보이지 않는 글자를 뺀다
     * (글자 방향을 뒤집어 확장자를 속이는 문자가 여기 든다). 너무 길면 확장자를 남기고 앞을 자른다.
     */
    private static String clean(String originalName) {
        String name = Normalizer.normalize(originalName == null ? "" : originalName, Normalizer.Form.NFC);
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1)
                .replaceAll("[\\p{Cntrl}\\p{Cf}]", "").strip();
        int dot = name.lastIndexOf('.');
        if (dot < 1) {
            throw new ApiException(BoardErrorCode.INVALID_FILE); // 이름이나 확장자가 없다
        }
        String extension = name.substring(dot);
        if (name.codePointCount(0, name.length()) <= NAME_MAX_LENGTH || extension.length() > 10) {
            return name;
        }
        return name.substring(0, name.offsetByCodePoints(0, NAME_MAX_LENGTH - extension.length())) + extension;
    }

    private void forget(PostFile file) {
        try {
            fileRepository.delete(file.fileId());
        } catch (IllegalStateException e) {
            // 남은 기록은 미연결 파일 정리(OPS-013)가 지운다
            log.warn("올리지 못한 파일의 기록을 지우지 못함: fileId={}", file.fileId(), e);
        }
    }
}
