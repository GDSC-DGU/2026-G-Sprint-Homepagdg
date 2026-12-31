package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;

/** {@link MailTemplateRepository}의 Firestore 구현. 필드는 backend/docs/rct-data-model.md 3-8과 같다. */
@Repository
class FirestoreMailTemplateRepository implements MailTemplateRepository {

    private static final String MAIL_TEMPLATES = "mailTemplates";
    private static final String VERSIONS = "versions";

    private final Firestore firestore;
    private final String usersCollection;

    FirestoreMailTemplateRepository(Firestore firestore,
            @Value("${AUTH_USERS_COLLECTION:}") String usersCollection) {
        this.firestore = firestore;
        this.usersCollection = usersCollection;
    }

    @Override
    public List<MailTemplate> findAll() {
        DocumentReference[] refs = Arrays.stream(MailTemplateKey.values())
                .map(key -> templates().document(key.name()))
                .toArray(DocumentReference[]::new);
        return FirestoreFutures.await(firestore.getAll(refs)).stream()
                .filter(DocumentSnapshot::exists)
                .map(FirestoreMailTemplateRepository::toTemplate)
                .toList();
    }

    @Override
    public Optional<MailTemplate> find(MailTemplateKey key) {
        DocumentSnapshot doc = FirestoreFutures.await(templates().document(key.name()).get());
        return doc.exists() ? Optional.of(toTemplate(doc)) : Optional.empty();
    }

    @Override
    public int save(MailTemplateKey key, String subject, String bodyMarkdown, String actorId, Instant now) {
        DocumentReference ref = templates().document(key.name());
        return FirestoreFutures.runTransaction(firestore, tx -> {
            Long current = tx.get(ref).get().getLong("version");
            int version = (current == null ? 0 : current.intValue()) + 1;
            Map<String, Object> fields = Map.of(
                    "subject", subject,
                    "bodyMarkdown", bodyMarkdown,
                    "version", version,
                    "updatedAt", Timestamp.ofTimeSecondsAndNanos(now.getEpochSecond(), now.getNano()),
                    "updatedBy", actorId);
            tx.create(ref.collection(VERSIONS).document(String.valueOf(version)), fields);
            tx.set(ref, fields);
            return version;
        });
    }

    @Override
    public Optional<String> findMemberEmail(String userId) {
        if (usersCollection.isBlank()) {
            throw new IllegalStateException("Firestore 회원 조회 설정이 비어 있습니다.");
        }
        return Optional.ofNullable(FirestoreFutures.await(
                firestore.collection(usersCollection).document(userId).get()).getString("email"));
    }

    private CollectionReference templates() {
        return firestore.collection(MAIL_TEMPLATES);
    }

    private static MailTemplate toTemplate(DocumentSnapshot doc) {
        String subject = doc.getString("subject");
        String bodyMarkdown = doc.getString("bodyMarkdown");
        Long version = doc.getLong("version");
        Timestamp updatedAt = doc.getTimestamp("updatedAt");
        if (subject == null || bodyMarkdown == null || version == null || updatedAt == null) {
            throw new IllegalStateException(doc.getReference().getPath() + " 의 저장 구조가 올바르지 않습니다.");
        }
        return new MailTemplate(MailTemplateKey.valueOf(doc.getId()), subject, bodyMarkdown, version.intValue(),
                Instant.ofEpochSecond(updatedAt.getSeconds(), updatedAt.getNanos()));
    }
}
