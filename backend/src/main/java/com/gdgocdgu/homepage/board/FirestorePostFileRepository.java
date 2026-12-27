package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;
import org.springframework.stereotype.Repository;

/** postFiles 컬렉션. 문서 ↔ {@link PostFile} 변환은 이 클래스 안에서만 한다. 필드 설명은 backend/docs/brd-data-model.md. */
@Repository
class FirestorePostFileRepository implements PostFileRepository {

    static final String COLLECTION = "postFiles";

    private final Firestore firestore;

    FirestorePostFileRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public void create(PostFile file) {
        Timestamp now = FirestorePostRepository.timestamp(file.createdAt());
        Map<String, Object> doc = new HashMap<>();
        doc.put("fileName", file.fileName());
        doc.put("type", file.type().name());
        doc.put("size", file.size());
        doc.put("objectPath", file.objectPath());
        doc.put("uploadedBy", file.uploadedBy());
        doc.put("postId", file.postId());
        doc.put("createdAt", now);
        doc.put("unlinkedAt", now);
        FirestoreFutures.await(ref(firestore, file.fileId()).create(doc));
    }

    @Override
    public Optional<PostFile> findById(String fileId) {
        return findAll(List.of(fileId)).stream().findFirst();
    }

    @Override
    public List<PostFile> findAll(Collection<String> fileIds) {
        DocumentReference[] refs = refs(firestore, fileIds);
        if (refs.length == 0) {
            return List.of();
        }
        return FirestoreFutures.await(firestore.getAll(refs)).stream()
                .filter(DocumentSnapshot::exists)
                .map(FirestorePostFileRepository::toFile)
                .toList();
    }

    @Override
    public void delete(String fileId) {
        FirestoreFutures.await(ref(firestore, fileId).delete());
    }

    /**
     * 글의 첨부가 before에서 after로 바뀔 때 파일 쪽 연결을 맞춘다. 읽기가 먼저 끝나야 하므로 트랜잭션에서 글을 쓰기 전에 부른다.
     * 새로 붙는 파일이 없거나 남의 것이거나 이미 다른 글에 있으면 INVALID_ATTACHMENT를 던져 아무것도 저장하지 않는다.
     */
    static void relink(Transaction tx, Firestore firestore, String postId, List<String> before, List<String> after,
            String actorId, Instant now) throws ExecutionException, InterruptedException {
        List<String> added = after.stream().filter(id -> !before.contains(id)).toList();
        if (!added.isEmpty()) {
            DocumentReference[] refs = refs(firestore, added);
            boolean allUsable = refs.length == added.size() && tx.getAll(refs).get().stream()
                    .allMatch(doc -> doc.exists() && toFile(doc).canBeAttachedBy(actorId));
            if (!allUsable) {
                throw new ApiException(BoardErrorCode.INVALID_ATTACHMENT);
            }
            for (DocumentReference ref : refs) {
                tx.update(ref, "postId", postId, "unlinkedAt", null);
            }
        }
        unlink(tx, firestore, before.stream().filter(id -> !after.contains(id)).toList(), now);
    }

    /** 글에서 뺀 파일. 바로 내려받을 수 없게 되고, 24시간 뒤 미연결 파일 정리(OPS-013)의 대상이 된다. */
    static void unlink(Transaction tx, Firestore firestore, Collection<String> fileIds, Instant now) {
        for (String fileId : fileIds) {
            tx.update(ref(firestore, fileId), "postId", null, "unlinkedAt", FirestorePostRepository.timestamp(now));
        }
    }

    private static DocumentReference[] refs(Firestore firestore, Collection<String> fileIds) {
        return fileIds.stream().filter(BoardIds::isValid).distinct()
                .map(id -> ref(firestore, id)).toArray(DocumentReference[]::new);
    }

    private static DocumentReference ref(Firestore firestore, String fileId) {
        return firestore.collection(COLLECTION).document(fileId);
    }

    private static PostFile toFile(DocumentSnapshot doc) {
        return new PostFile(
                doc.getId(),
                doc.getString("fileName"),
                PostFileType.valueOf(doc.getString("type")),
                doc.getLong("size"),
                doc.getString("uploadedBy"),
                doc.getString("postId"),
                FirestorePostRepository.instant(doc.getTimestamp("createdAt")));
    }
}
