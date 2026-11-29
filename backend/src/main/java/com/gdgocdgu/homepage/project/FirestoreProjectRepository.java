package com.gdgocdgu.homepage.project;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.stereotype.Repository;

/**
 * projects 컬렉션 읽기. 문서 ↔ {@link Project} 변환은 이 클래스 안에서만 한다.
 *
 * <p>문서 필드: title, summary, description (string) · cohort (string, "4" · "4.5") ·
 * members (array&lt;string&gt;) · links (array&lt;map{label, url}&gt;) · isPublic, deleted (boolean) ·
 * createdAt, updatedAt (timestamp) · createdBy, updatedBy (string, 운영진 userId). 문서 ID가 projectId(prj_xxx).
 */
@Repository
class FirestoreProjectRepository implements ProjectRepository {

    static final String COLLECTION = "projects";

    private final Firestore firestore;

    FirestoreProjectRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    /**
     * 같음 조건 두 개만 쓰므로 복합 색인 없이 동작한다(Firestore가 단일 필드 색인을 합쳐 처리).
     * isPublic · deleted 필드가 없는 문서는 결과에 나오지 않는다. 등록(PRJ-006)은 두 필드를 항상 저장하고,
     * 공개 전환(PRJ-008) · 삭제(PRJ-009)도 boolean 값으로 바꿔야 한다.
     */
    @Override
    public List<Project> findAllPublic() {
        return FirestoreFutures.await(firestore.collection(COLLECTION)
                        .whereEqualTo("isPublic", true)
                        .whereEqualTo("deleted", false)
                        .get())
                .getDocuments().stream()
                .map(FirestoreProjectRepository::toProject)
                .toList();
    }

    /** 같음 조건 하나뿐이라 단일 필드 색인으로 동작한다. */
    @Override
    public List<Project> findAllNotDeleted() {
        return FirestoreFutures.await(firestore.collection(COLLECTION)
                        .whereEqualTo("deleted", false)
                        .get())
                .getDocuments().stream()
                .map(FirestoreProjectRepository::toProject)
                .toList();
    }

    @Override
    public Optional<Project> findById(String projectId) {
        DocumentSnapshot doc = FirestoreFutures.await(firestore.collection(COLLECTION).document(projectId).get());
        return doc.exists() ? Optional.of(toProject(doc)) : Optional.empty();
    }

    static Project toProject(DocumentSnapshot doc) {
        return new Project(
                doc.getId(),
                doc.getString("title"),
                doc.getString("summary"),
                doc.getString("description"),
                cohort(doc.get("cohort")),
                stringList(doc.get("members")),
                links(doc.get("links")),
                Boolean.TRUE.equals(doc.getBoolean("isPublic")),
                Boolean.TRUE.equals(doc.getBoolean("deleted")),
                toInstant(doc.getTimestamp("createdAt")),
                doc.getString("createdBy"),
                toInstant(doc.getTimestamp("updatedAt")),
                doc.getString("updatedBy"));
    }

    /** 문자열로 저장하는 것이 규칙이지만, 숫자로 잘못 들어간 값(4)도 "4"로 읽는다. */
    private static String cohort(Object value) {
        return value == null ? null : String.valueOf(value);
    }

    private static Instant toInstant(Timestamp timestamp) {
        return timestamp == null ? null : Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
    }

    private static List<String> stringList(Object value) {
        if (value instanceof List<?> list) {
            return list.stream().filter(Objects::nonNull).map(String::valueOf).toList();
        }
        return List.of();
    }

    private static List<Project.Link> links(Object value) {
        if (value instanceof List<?> list) {
            return list.stream()
                    .filter(Map.class::isInstance)
                    .map(item -> (Map<?, ?>) item)
                    .map(map -> new Project.Link(stringOrNull(map.get("label")), stringOrNull(map.get("url"))))
                    .toList();
        }
        return List.of();
    }

    private static String stringOrNull(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
