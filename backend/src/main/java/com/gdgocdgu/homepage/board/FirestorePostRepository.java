package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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
        doc.put("viewCount", post.viewCount());
        doc.put("commentCount", post.commentCount());
        doc.put("createdAt", now);
        doc.put("updatedAt", now);
        doc.put("updatedBy", post.authorId());
        doc.put("deletedAt", null);
        doc.put("deletedBy", null);
        FirestoreFutures.await(ref(post.postId()).create(doc));
    }

    @Override
    public Optional<Post> update(String postId, UnaryOperator<Post> change, String actorId, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot doc = tx.get(ref(postId)).get();
            if (!doc.exists()) {
                return Optional.empty();
            }
            Post current = toPost(doc);
            Post changed = change.apply(current);
            Map<String, Object> fields = changeableFields(changed);
            fields.put("updatedAt", timestamp(now));
            fields.put("updatedBy", actorId);
            if (changed.deleted() && !current.deleted()) {
                fields.put("deletedAt", timestamp(now));
                fields.put("deletedBy", actorId);
            }
            tx.update(ref(postId), fields);
            return Optional.of(changed);
        });
    }

    @Override
    public void increaseViewCount(String postId) {
        FirestoreFutures.await(ref(postId).update("viewCount", FieldValue.increment(1)));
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
        fields.put("closedByAuthor", post.closedByAuthor());
        fields.put("edited", post.edited());
        fields.put("deleted", post.deleted());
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
                doc.getString("contactUrl"));
        return new Post(
                doc.getId(),
                Board.valueOf(doc.getString("board")),
                content,
                doc.getString("authorId"),
                doc.getString("authorName"),
                Boolean.TRUE.equals(doc.getBoolean("byAdmin")),
                Boolean.TRUE.equals(doc.getBoolean("closedByAuthor")),
                count(doc.getLong("viewCount")),
                count(doc.getLong("commentCount")),
                Boolean.TRUE.equals(doc.getBoolean("edited")),
                Boolean.TRUE.equals(doc.getBoolean("deleted")),
                instant(doc.getTimestamp("createdAt")));
    }

    private static LocalDate date(String value) {
        return value == null ? null : LocalDate.parse(value);
    }

    private static List<TeamPart> parts(Object value) {
        return value instanceof List<?> list
                ? list.stream().map(part -> TeamPart.valueOf(String.valueOf(part))).toList()
                : List.of();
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
