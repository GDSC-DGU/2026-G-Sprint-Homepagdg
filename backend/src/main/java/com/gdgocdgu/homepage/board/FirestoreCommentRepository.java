package com.gdgocdgu.homepage.board;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldValue;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Repository;

/** postComments 컬렉션. 필드 설명은 backend/docs/brd-data-model.md. */
@Repository
class FirestoreCommentRepository implements CommentRepository {

    static final String COLLECTION = "postComments";

    private final Firestore firestore;

    FirestoreCommentRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    /** 같음 조건 두 개만 쓰므로 복합 색인 없이 동작한다. */
    @Override
    public List<Comment> findAllNotDeletedByPost(String postId) {
        return FirestoreFutures.await(firestore.collection(COLLECTION)
                        .whereEqualTo("postId", postId)
                        .whereEqualTo("deleted", false)
                        .get())
                .getDocuments().stream()
                .map(FirestoreCommentRepository::toComment)
                .toList();
    }

    /** 같음 조건 두 개만 쓰므로 복합 색인 없이 동작한다. */
    @Override
    public List<Comment> findAllNotDeleted(Board board) {
        return FirestoreFutures.await(firestore.collection(COLLECTION)
                        .whereEqualTo("board", board.name())
                        .whereEqualTo("deleted", false)
                        .get())
                .getDocuments().stream()
                .map(FirestoreCommentRepository::toComment)
                .toList();
    }

    @Override
    public Comment create(String postId, Function<Post, Comment> write) {
        if (!BoardIds.isValid(postId)) {
            return write.apply(null);
        }
        DocumentReference postRef = firestore.collection(FirestorePostRepository.COLLECTION).document(postId);
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot post = tx.get(postRef).get();
            Comment comment = write.apply(post.exists() ? FirestorePostRepository.toPost(post) : null);
            tx.create(firestore.collection(COLLECTION).document(comment.commentId()), toDoc(comment));
            tx.update(postRef, "commentCount", FieldValue.increment(1));
            return comment;
        });
    }

    @Override
    public int deleteAll(Collection<String> commentIds, String actorId, Instant now) {
        return FirestorePostRepository.softDelete(firestore, COLLECTION, commentIds, actorId, now, (tx, deleted) ->
                deleted.stream()
                        .collect(Collectors.groupingBy(doc -> doc.getString("postId"), Collectors.counting()))
                        .forEach((postId, count) -> tx.update(
                                firestore.collection(FirestorePostRepository.COLLECTION).document(postId),
                                "commentCount", FieldValue.increment(-count))));
    }

    private static Map<String, Object> toDoc(Comment comment) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("postId", comment.postId());
        doc.put("board", comment.board().name());
        doc.put("content", comment.content());
        doc.put("authorId", comment.authorId());
        doc.put("authorName", comment.authorName());
        doc.put("createdAt", FirestorePostRepository.timestamp(comment.createdAt()));
        doc.put("deleted", false);
        doc.put("deletedAt", null);
        doc.put("deletedBy", null);
        return doc;
    }

    static Comment toComment(DocumentSnapshot doc) {
        return new Comment(
                doc.getId(),
                doc.getString("postId"),
                Board.valueOf(doc.getString("board")),
                doc.getString("content"),
                doc.getString("authorId"),
                doc.getString("authorName"),
                FirestorePostRepository.instant(doc.getTimestamp("createdAt")));
    }
}
