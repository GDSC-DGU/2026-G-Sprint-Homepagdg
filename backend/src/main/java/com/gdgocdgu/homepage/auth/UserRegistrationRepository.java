package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/** 회원, 중복 방지 키, 등록 이력을 한 트랜잭션에서 저장한다. */
@Repository
class UserRegistrationRepository {

    private final Firestore firestore;
    private final UserIdentityRepository identityRepository;
    private final String usersCollection;
    private final String googleSubjectField;
    private final String activeField;

    UserRegistrationRepository(@Lazy Firestore firestore, UserIdentityRepository identityRepository,
                               @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
                               @Value("${AUTH_GOOGLE_SUB_FIELD:}") String googleSubjectField,
                               @Value("${AUTH_USER_ACTIVE_FIELD:}") String activeField) {
        this.firestore = firestore;
        this.identityRepository = identityRepository;
        this.usersCollection = usersCollection;
        this.googleSubjectField = googleSubjectField;
        this.activeField = activeField;
    }

    String register(CreateUserRequest request, String actorId, Instant now) {
        requireSettings();
        String userId = "usr_" + UUID.randomUUID().toString().replace("-", "");
        String logId = "log_" + UUID.randomUUID().toString().replace("-", "");
        Timestamp createdAt = Timestamp.ofTimeSecondsAndNanos(now.getEpochSecond(), now.getNano());
        CollectionReference users = firestore.collection(usersCollection);
        DocumentReference user = users.document(userId);
        DocumentReference log = firestore.collection("userChangeLogs").document(logId);

        return FirestoreFutures.runTransaction(firestore, transaction -> {
            var keys = identityRepository.requireAvailable(transaction, request.studentId(), request.email());
            if ("ADMIN".equals(request.role())) {
                incrementAdminCount(transaction, users, createdAt);
            }

            // 중복 검사가 끝나면 회원, 식별 키, 등록 이력을 함께 생성한다.
            transaction.create(user, userFields(request, createdAt));
            identityRepository.createKeys(transaction, keys, userId, createdAt);
            transaction.create(log, Map.of(
                    "type", "USER_CREATED",
                    "createdAt", createdAt,
                    "actor", Map.of("type", "ADMIN", "userId", actorId),
                    "target", Map.of("userId", userId),
                    "content", "사용자를 추가함"));
            return userId;
        });
    }

    private Map<String, Object> userFields(CreateUserRequest request, Timestamp createdAt) {
        Map<String, Object> fields = new HashMap<>();
        fields.put("name", request.name());
        fields.put("studentId", request.studentId());
        fields.put("email", request.email());
        fields.put("role", request.role());
        fields.put("cohort", request.cohort());
        fields.put(googleSubjectField, null);
        fields.put("googleEmail", null);
        fields.put(activeField, true);
        fields.put("authVersion", 0L);
        // 아직 Google 계정을 연결하지 않았고 초대 메일도 보내지 않은 상태다.
        fields.put("activeInvitationKey", null);
        fields.put("pendingInvitationKey", null);
        fields.put("invitationLeaseUntil", null);
        fields.put("invitationRetryAt", null);
        fields.put("deactivatedAt", null);
        fields.put("privacyDeleteAfter", null);
        fields.put("privacyState", "PRESENT");
        fields.put("personalDataDeletedAt", null);
        fields.put("createdAt", createdAt);
        fields.put("updatedAt", createdAt);
        return fields;
    }

    private void incrementAdminCount(Transaction transaction, CollectionReference users, Timestamp now)
            throws ExecutionException, InterruptedException {
        DocumentReference admins = firestore.collection("authState").document("admins");
        DocumentSnapshot state = transaction.get(admins).get();
        if (state.exists()) {
            if (!(state.get("activeCount") instanceof Long count) || count < 0) {
                throw new IllegalStateException("Firestore 활성 운영진 수가 올바르지 않습니다.");
            }
            transaction.update(admins, Map.of("activeCount", Math.addExact(count, 1L), "updatedAt", now));
            return;
        }

        // 초기 집계 문서가 없으면 기존 활성 운영진 수부터 계산한다.
        long activeCount = transaction.get(users.whereEqualTo("role", "ADMIN").select(activeField)).get()
                .getDocuments().stream().filter(member -> Boolean.TRUE.equals(member.get(activeField))).count();
        transaction.create(admins, Map.of("activeCount", activeCount + 1L, "updatedAt", now));
    }

    private void requireSettings() {
        if (usersCollection.isBlank() || googleSubjectField.isBlank() || activeField.isBlank()) {
            throw new IllegalStateException("Firestore 회원 저장 설정이 비어 있습니다.");
        }
    }
}
