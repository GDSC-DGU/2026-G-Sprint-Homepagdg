package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.Transaction;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ExecutionException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/** 회원 등록과 Google 계정 연결 트랜잭션에서 중복 검사와 식별 키 생성을 담당한다. */
@Repository
class UserIdentityRepository {

    static final String COLLECTION = "userIdentityKeys";

    private final Firestore firestore;
    private final UserIdentityKeyGenerator keyGenerator;
    private final String usersCollection;

    UserIdentityRepository(@Lazy Firestore firestore, UserIdentityKeyGenerator keyGenerator,
                           @Value("${AUTH_USERS_COLLECTION:}") String usersCollection) {
        this.firestore = firestore;
        this.keyGenerator = keyGenerator;
        this.usersCollection = usersCollection;
    }

    /** 식별 키를 도입하기 전에 연결된 회원도 중복 검사에 포함한다. */
    DocumentReference requireGoogleAvailable(Transaction transaction, String subjectField, String subject)
            throws ExecutionException, InterruptedException {
        DocumentReference key = firestore.collection(COLLECTION).document(keyGenerator.googleKey(subject));
        if (transaction.get(key).get().exists()) {
            throw new ApiException(AuthErrorCode.GOOGLE_ACCOUNT_ALREADY_LINKED);
        }
        var linked = firestore.collection(usersCollection).whereEqualTo(subjectField, subject).limit(1);
        if (!transaction.get(linked).get().isEmpty()) {
            throw new ApiException(AuthErrorCode.GOOGLE_ACCOUNT_ALREADY_LINKED);
        }
        return key;
    }

    void createGoogleKey(Transaction transaction, DocumentReference key, String userId, Timestamp createdAt) {
        transaction.create(key, Map.of("kind", "GOOGLE_SUB", "userId", userId, "createdAt", createdAt));
    }

    /** 식별 키 도입 전 연결된 회원은 키가 없을 수 있다. 다른 회원의 키는 삭제하지 않는다. */
    Optional<DocumentReference> findOwnedGoogleKey(Transaction transaction, String subject, String userId)
            throws ExecutionException, InterruptedException {
        DocumentReference key = firestore.collection(COLLECTION).document(keyGenerator.googleKey(subject));
        var snapshot = transaction.get(key).get();
        if (!snapshot.exists()) {
            return Optional.empty();
        }
        if (!userId.equals(snapshot.get("userId")) || !"GOOGLE_SUB".equals(snapshot.get("kind"))) {
            throw new IllegalStateException("Google 계정 식별 키의 소유자가 일치하지 않습니다.");
        }
        return Optional.of(key);
    }

    /** 검증·정규화한 값을 넘긴다. 반환된 키는 회원 저장과 같은 트랜잭션에서 생성한다. */
    RegistrationKeys requireAvailable(Transaction transaction, String studentId, String email)
            throws ExecutionException, InterruptedException {
        if (usersCollection.isBlank()) {
            throw new IllegalStateException("AUTH_USERS_COLLECTION이 설정되지 않았습니다.");
        }

        CollectionReference keys = firestore.collection(COLLECTION);
        DocumentReference studentKey = keys.document(keyGenerator.studentIdKey(studentId));
        DocumentReference emailKey = keys.document(keyGenerator.emailKey(email));

        if (transaction.get(studentKey).get().exists()) {
            throw new ApiException(AuthErrorCode.STUDENT_ID_ALREADY_EXISTS);
        }
        if (transaction.get(emailKey).get().exists()) {
            throw new ApiException(AuthErrorCode.EMAIL_ALREADY_EXISTS);
        }

        // 기존 회원의 키를 모두 채우기 전에도 중복 등록을 막는다.
        List<QueryDocumentSnapshot> members = transaction.get(firestore.collection(usersCollection)
                .select("studentId", "email")).get().getDocuments();
        boolean emailExists = false;
        for (QueryDocumentSnapshot member : members) {
            if (member.get("studentId") instanceof String existingStudentId
                    && studentId.equals(IdentityNormalizer.studentId(existingStudentId))) {
                throw new ApiException(AuthErrorCode.STUDENT_ID_ALREADY_EXISTS);
            }
            if (member.get("email") instanceof String existingEmail
                    && email.equals(IdentityNormalizer.email(existingEmail))) {
                emailExists = true;
            }
        }
        if (emailExists) {
            throw new ApiException(AuthErrorCode.EMAIL_ALREADY_EXISTS);
        }
        return new RegistrationKeys(studentKey, emailKey);
    }

    /** 모든 조회를 마친 후 회원 문서와 함께 키를 생성한다. create는 기존 키를 덮어쓰지 않는다. */
    void createKeys(Transaction transaction, RegistrationKeys keys, String userId, Timestamp createdAt) {
        transaction.create(keys.studentId(), Map.of("kind", "STUDENT_ID", "userId", userId, "createdAt", createdAt));
        transaction.create(keys.email(), Map.of("kind", "EMAIL", "userId", userId, "createdAt", createdAt));
    }

    record RegistrationKeys(DocumentReference studentId, DocumentReference email) {
    }
}
