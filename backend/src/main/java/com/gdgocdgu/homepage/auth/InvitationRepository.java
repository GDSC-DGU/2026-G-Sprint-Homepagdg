package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/** 초대 문서와 회원의 발송 예약을 같은 트랜잭션에서 저장한다. */
@Repository
class InvitationRepository {

    private static final String COLLECTION = "authInvitations";

    private final Firestore firestore;
    private final String usersCollection;
    private final String googleSubjectField;
    private final String activeField;

    InvitationRepository(@Lazy Firestore firestore,
                         @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
                         @Value("${AUTH_GOOGLE_SUB_FIELD:}") String googleSubjectField,
                         @Value("${AUTH_USER_ACTIVE_FIELD:}") String activeField) {
        this.firestore = firestore;
        this.usersCollection = usersCollection;
        this.googleSubjectField = googleSubjectField;
        this.activeField = activeField;
    }

    String reserveInitial(String userId, String tokenHash, Instant now, Instant leaseUntil, Instant retryAt) {
        if (usersCollection.isBlank() || googleSubjectField.isBlank() || activeField.isBlank()) {
            throw new IllegalStateException("Firestore 회원 조회 설정이 비어 있습니다.");
        }
        DocumentReference memberRef = firestore.collection(usersCollection).document(userId);
        DocumentReference invitationRef = firestore.collection(COLLECTION).document(tokenHash);
        Timestamp createdAt = timestamp(now);
        Timestamp leaseAt = timestamp(leaseUntil);

        return FirestoreFutures.runTransaction(firestore, transaction -> {
            DocumentSnapshot member = transaction.get(memberRef).get();
            if (!member.exists()) {
                throw new ApiException(AuthErrorCode.USER_NOT_FOUND);
            }
            if (!Boolean.TRUE.equals(member.get(activeField))) {
                throw new ApiException(AuthErrorCode.USER_INACTIVE);
            }
            if (member.get(googleSubjectField) != null) {
                throw new ApiException(AuthErrorCode.USER_ALREADY_LINKED);
            }
            // 최초 초대에서 기존 발송 예약이나 활성 링크를 덮어쓰지 않는다.
            if (member.get("pendingInvitationKey") != null || member.get("activeInvitationKey") != null) {
                throw new IllegalStateException("이미 초대 링크가 발급되었거나 발송을 준비 중입니다.");
            }
            String recipient = IdentityNormalizer.email(member.get("email") instanceof String email ? email : null);
            if (recipient == null) {
                throw new IllegalStateException("회원의 초대 메일 수신 주소가 올바르지 않습니다.");
            }

            transaction.create(invitationRef, pendingFields(userId, createdAt, leaseAt));
            transaction.update(memberRef, Map.of(
                    "pendingInvitationKey", tokenHash,
                    "invitationLeaseUntil", leaseAt,
                    "invitationRetryAt", timestamp(retryAt),
                    "updatedAt", createdAt));
            return recipient;
        });
    }

    private Map<String, Object> pendingFields(String userId, Timestamp now, Timestamp leaseUntil) {
        Map<String, Object> fields = new HashMap<>();
        fields.put("userId", userId);
        fields.put("status", "PENDING_SEND");
        fields.put("mailStatus", "PENDING");
        fields.put("mailStatusUpdatedAt", now);
        fields.put("createdAt", now);
        // 메일 발송 성공이 확인되기 전에는 72시간 유효 기간이 시작되지 않는다.
        fields.put("sentAt", null);
        fields.put("expiresAt", null);
        fields.put("usedAt", null);
        fields.put("revokedAt", null);
        fields.put("deleteAfter", leaseUntil);
        return fields;
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
