package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.BiConsumer;
import java.util.function.UnaryOperator;
import org.springframework.stereotype.Repository;

/** posts 컬렉션. 문서 ↔ {@link Post} 변환은 이 클래스 안에서만 한다. 필드 설명은 backend/docs/brd-data-model.md. */
@Repository
class FirestorePostRepository implements PostRepository {

    static final String COLLECTION = "posts";

    private final Firestore firestore;

    FirestorePostRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    /** 같음 조건 두 개만 쓰므로 복합 색인 없이 동작한다(Firestore가 단일 필드 색인을 합쳐 처리). */
    @Override
    public List<Post> findAllNotDeleted(Board board) {
        return FirestoreFutures.await(firestore.collection(COLLECTION)
                        .whereEqualTo("board", board.name())
                        .whereEqualTo("deleted", false)
                        .get())
                .getDocuments().stream()
                .map(FirestorePostRepository::toPost)
                .toList();
    }

    @Override
    public Optional<Post> findById(String postId) {
        if (!BoardIds.isValid(postId)) {
            return Optional.empty();
        }
        DocumentSnapshot doc = FirestoreFutures.await(ref(postId).get());
        return doc.exists() ? Optional.of(toPost(doc)) : Optional.empty();
    }

    @Override
    public void create(Post post) {
        Timestamp now = timestamp(post.createdAt());
        Map<String, Object> doc = changeableFields(post);
        doc.put("board", post.board().name());
        doc.put("authorId", post.authorId());
        doc.put("authorName", post.authorName());
        doc.put("byAdmin", post.byAdmin());
        doc.put("createdByName", post.byAdmin() ? post.adminLog().createdByName() : null);
        doc.put("viewCount", post.viewCount());
        doc.put("commentCount", post.commentCount());
        doc.put("createdAt", now);
        doc.put("updatedAt", now);
        doc.put("updatedBy", post.authorId());
        doc.put("deletedAt", null);
        doc.put("deletedBy", null);
        FirestoreFutures.runTransaction(firestore, tx -> {
            FirestorePostFileRepository.relink(tx, firestore, post.postId(), List.of(), post.content().attachmentIds(),
                    post.authorId(), post.createdAt());
            tx.create(ref(post.postId()), doc);
            return null;
        });
    }

    @Override
    public Optional<Post> update(String postId, UnaryOperator<Post> change, String actorId, Instant now) {
        if (!BoardIds.isValid(postId)) {
            return Optional.empty();
        }
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot doc = tx.get(ref(postId)).get();
            if (!doc.exists()) {
                return Optional.empty();
            }
            Post current = toPost(doc);
            Post changed = change.apply(current);
            if (changed.equals(current)) {
                return Optional.of(current); // 바뀐 것이 없으면 수정 시각과 수정한 사람도 그대로 둔다
            }
            Map<String, Object> fields = changeableFields(changed);
            fields.put("updatedAt", timestamp(now));
            fields.put("updatedBy", actorId);
            if (changed.deleted() && !current.deleted()) {
                fields.put("deletedAt", timestamp(now));
                fields.put("deletedBy", actorId);
            }
            FirestorePostFileRepository.relink(tx, firestore, postId, attached(current), attached(changed), actorId, now);
            tx.update(ref(postId), fields);
            return Optional.of(changed);
        });
    }

    @Override
    public void increaseViewCount(String postId) {
        FirestoreFutures.await(ref(postId).update("viewCount", FieldValue.increment(1)));
    }

    @Override
    public int deleteAll(Collection<String> postIds, String actorId, Instant now) {
        return softDelete(firestore, COLLECTION, postIds, actorId, now, (tx, deleted) -> FirestorePostFileRepository.unlink(
                tx, firestore, deleted.stream().flatMap(doc -> strings(doc.get("attachmentIds")).stream()).toList(), now));
    }

    /**
     * 글과 댓글이 함께 쓰는 일괄 삭제. 삭제할 문서를 모두 읽은 뒤 한 트랜잭션에서 바꾼다.
     *
     * @param after 이번에 삭제하는 문서들로 같은 트랜잭션에서 더 할 일
     */
    static int softDelete(Firestore firestore, String collection, Collection<String> ids, String actorId, Instant now,
            BiConsumer<Transaction, List<DocumentSnapshot>> after) {
        DocumentReference[] refs = ids.stream().filter(BoardIds::isValid).distinct()
                .map(firestore.collection(collection)::document).toArray(DocumentReference[]::new);
        if (refs.length == 0) {
            return 0;
        }
        return FirestoreFutures.runTransaction(firestore, tx -> {
            List<DocumentSnapshot> targets = tx.getAll(refs).get().stream()
                    .filter(doc -> doc.exists() && !Boolean.TRUE.equals(doc.getBoolean("deleted")))
                    .toList();
            for (DocumentSnapshot doc : targets) {
                tx.update(doc.getReference(), "deleted", true, "deletedAt", timestamp(now), "deletedBy", actorId);
            }
            after.accept(tx, targets);
            return targets.size();
        });
    }

    private DocumentReference ref(String postId) {
        return firestore.collection(COLLECTION).document(postId);
    }

    /** 수정 · 삭제로 바뀔 수 있는 필드. 다른 요청이 함께 올리는 조회수 · 댓글 수는 넣지 않는다. */
    private static Map<String, Object> changeableFields(Post post) {
        PostContent content = post.content();
        Map<String, Object> fields = new HashMap<>();
        fields.put("category", content.category().name());
        fields.put("title", content.title());
        fields.put("content", content.body());
        fields.put("startDate", content.startDate() == null ? null : content.startDate().toString());
        fields.put("endDate", content.endDate() == null ? null : content.endDate().toString());
        fields.put("parts", content.parts().stream().map(Enum::name).toList());
        fields.put("headcount", content.headcount());
        fields.put("contactUrl", content.contactUrl());
        fields.put("attachmentIds", content.attachmentIds());
        fields.put("closedByAuthor", post.closedByAuthor());
        fields.put("edited", post.edited());
        fields.put("deleted", post.deleted());
        fields.put("updatedByName", post.byAdmin() ? post.adminLog().updatedByName() : null);
        return fields;
    }

    static Post toPost(DocumentSnapshot doc) {
        Long headcount = doc.getLong("headcount");
        PostContent content = new PostContent(
                PostCategory.valueOf(doc.getString("category")),
                doc.getString("title"),
                doc.getString("content"),
                date(doc.getString("startDate")),
                date(doc.getString("endDate")),
                parts(doc.get("parts")),
                headcount == null ? null : headcount.intValue(),
                doc.getString("contactUrl"),
                strings(doc.get("attachmentIds")));
        return new Post(
                doc.getId(),
                Board.valueOf(doc.getString("board")),
                content,
                doc.getString("authorId"),
                doc.getString("authorName"),
                adminLog(doc),
                Boolean.TRUE.equals(doc.getBoolean("closedByAuthor")),
                count(doc.getLong("viewCount")),
                count(doc.getLong("commentCount")),
                Boolean.TRUE.equals(doc.getBoolean("edited")),
                Boolean.TRUE.equals(doc.getBoolean("deleted")),
                instant(doc.getTimestamp("createdAt")));
    }

    private static Post.AdminLog adminLog(DocumentSnapshot doc) {
        if (!Boolean.TRUE.equals(doc.getBoolean("byAdmin"))) {
            return null;
        }
        boolean edited = Boolean.TRUE.equals(doc.getBoolean("edited"));
        return new Post.AdminLog(doc.getString("createdByName"), doc.getString("updatedByName"),
                edited ? instant(doc.getTimestamp("updatedAt")) : null);
    }

    private static LocalDate date(String value) {
        return value == null ? null : LocalDate.parse(value);
    }

    private static List<TeamPart> parts(Object value) {
        return strings(value).stream().map(TeamPart::valueOf).toList();
    }

    /** 배열 필드. 없으면 빈 목록(첨부가 생기기 전에 저장한 글에는 attachmentIds가 없다). */
    private static List<String> strings(Object value) {
        return value instanceof List<?> list ? list.stream().map(String::valueOf).toList() : List.of();
    }

    /** 지금 이 글이 붙들고 있어야 하는 파일. 삭제한 글은 없다. */
    private static List<String> attached(Post post) {
        return post.deleted() ? List.of() : post.content().attachmentIds();
    }

    private static long count(Long value) {
        return value == null ? 0 : value;
    }

    static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
    }

    static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
