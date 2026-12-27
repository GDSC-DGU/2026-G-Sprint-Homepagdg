package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.auth.InvitationService.SendType;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.function.Function;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/** 초대 문서와 회원의 초대 상태를 같은 트랜잭션에서 조회하거나 변경한다. */
@Repository
class InvitationRepository {

    private static final String COLLECTION = "authInvitations";
    private static final Duration INVITATION_LIFETIME = Duration.ofHours(72);

    private final Firestore firestore;
    private final UserIdentityRepository identities;
    private final LoginMemberRepository loginMembers;
    private final Clock clock;
    private final String usersCollection;
    private final String googleSubjectField;
    private final String activeField;

    InvitationRepository(@Lazy Firestore firestore,
                         UserIdentityRepository identities, LoginMemberRepository loginMembers, Clock clock,
                         @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
                         @Value("${AUTH_GOOGLE_SUB_FIELD:}") String googleSubjectField,
                         @Value("${AUTH_USER_ACTIVE_FIELD:}") String activeField) {
        this.firestore = firestore;
        this.identities = identities;
        this.loginMembers = loginMembers;
        this.clock = clock;
        this.usersCollection = usersCollection;
        this.googleSubjectField = googleSubjectField;
        this.activeField = activeField;
    }

    /** 초대와 회원을 같은 시점 기준으로 읽는다. 링크 사용 처리는 계정 연결 단계에서 한다. */
    InviteeDetails findInvitee(String tokenHash, Instant now) {
        requireSettings();
        DocumentReference invitationRef = firestore.collection(COLLECTION).document(tokenHash);
        return FirestoreFutures.runTransaction(firestore, transaction -> {
            DocumentSnapshot member = requireInvitee(transaction, invitationRef, tokenHash, timestamp(now));
            return new InviteeDetails(member.getString("name"), member.getString("studentId"));
        });
    }

    /** 연결 해제와 기존 세션·초대 무효화를 함께 확정하고, 새 초대 발송 가능 여부를 반환한다. */
    boolean unlinkGoogle(String userId, String actorId) {
        requireSettings();
        DocumentReference memberRef = firestore.collection(usersCollection).document(userId);
        DocumentReference logRef = firestore.collection("userChangeLogs")
                .document("log_" + UUID.randomUUID().toString().replace("-", ""));
        return FirestoreFutures.runTransaction(firestore, transaction -> {
            DocumentSnapshot member = transaction.get(memberRef).get();
            if (!member.exists() || isDeletingOrDeleted(member)) {
                throw new ApiException(AuthErrorCode.USER_NOT_FOUND);
            }
            String subject = member.getString(googleSubjectField);
            if (subject == null || subject.isBlank()) {
                throw new ApiException(AuthErrorCode.USER_ALREADY_UNLINKED);
            }

            // Firestore는 모든 조회를 쓰기 전에 끝내야 한다.
            var googleKey = identities.findOwnedGoogleKey(transaction, subject, userId);
            var active = findInvitation(transaction, member.getString("activeInvitationKey"), userId, "ACTIVE");
            var pending = findInvitation(transaction, member.getString("pendingInvitationKey"), userId, "PENDING_SEND");
            Timestamp now = timestamp(clock.instant());
            Map<String, Object> fields = new HashMap<>();
            fields.put(googleSubjectField, null);
            fields.put("googleEmail", null);
            fields.put("authVersion", Math.incrementExact(LoginMemberRepository.authVersion(member)));
            fields.put("activeInvitationKey", null);
            fields.put("pendingInvitationKey", null);
            fields.put("invitationLeaseUntil", null);
            fields.put("invitationRetryAt", null);
            fields.put("updatedAt", now);

            googleKey.ifPresent(transaction::delete);
            active.ifPresent(link -> revoke(transaction, link, now));
            pending.ifPresent(link -> revoke(transaction, link, now));
            transaction.update(memberRef, fields);
            transaction.create(logRef, Map.of(
                    "type", "GOOGLE_ACCOUNT_UNLINKED", "createdAt", now,
                    "actor", Map.of("type", "ADMIN", "userId", actorId),
                    "target", Map.of("userId", userId), "content", "Google 계정 연결을 해제함"));
            return Boolean.TRUE.equals(member.get(activeField));
        });
    }

    /** 조회 이후 링크나 회원 상태가 바뀌었을 수 있어 연결 시점에 다시 확인한다. */
    LoginSession accept(String tokenHash, GoogleTokenVerifier.GoogleAccount account,
                        Function<LoginMember, LoginSession> issueSession) {
        requireSettings();
        DocumentReference invitationRef = firestore.collection(COLLECTION).document(tokenHash);
        DocumentReference logRef = firestore.collection("userChangeLogs")
                .document("log_" + UUID.randomUUID().toString().replace("-", ""));
        return FirestoreFutures.runTransaction(firestore, transaction -> {
            // 재시도할 때도 현재 시각으로 만료를 검사한다.
            Timestamp now = timestamp(clock.instant());
            DocumentSnapshot member = requireInvitee(transaction, invitationRef, tokenHash, now);
            DocumentReference googleKey = identities.requireGoogleAvailable(transaction, googleSubjectField, account.subject());
            LoginSession session = issueSession.apply(loginMembers.readMember(member));
            String userId = member.getId();

            identities.createGoogleKey(transaction, googleKey, userId, now);
            Map<String, Object> fields = new HashMap<>();
            fields.put(googleSubjectField, account.subject());
            fields.put("googleEmail", account.email());
            fields.put("activeInvitationKey", null);
            fields.put("pendingInvitationKey", null);
            fields.put("invitationLeaseUntil", null);
            fields.put("updatedAt", now);
            transaction.update(member.getReference(), fields);
            transaction.update(invitationRef, Map.of("status", "USED", "usedAt", now, "deleteAfter", now));
            loginMembers.createSession(transaction, session);
            transaction.create(logRef, Map.of(
                    "type", "GOOGLE_ACCOUNT_LINKED", "createdAt", now,
                    "actor", Map.of("type", "SELF", "userId", userId),
                    "target", Map.of("userId", userId), "content", "Google 계정을 연결함"));
            return session;
        });
    }

    private DocumentSnapshot requireInvitee(Transaction transaction, DocumentReference invitationRef,
                                            String tokenHash, Timestamp now)
            throws ExecutionException, InterruptedException {
        DocumentSnapshot invitation = transaction.get(invitationRef).get();
        if (!isActiveInvitation(invitation, now)
                || !(invitation.get("userId") instanceof String userId)
                || userId.isBlank() || userId.contains("/")) {
            throw new ApiException(AuthErrorCode.INVITATION_UNAVAILABLE);
        }
        DocumentReference memberRef = firestore.collection(usersCollection).document(userId);
        DocumentSnapshot member = transaction.get(memberRef).get();
        if (!member.exists() || !tokenHash.equals(member.get("activeInvitationKey"))
                || member.get(googleSubjectField) != null || isDeletingOrDeleted(member)) {
            throw new ApiException(AuthErrorCode.INVITATION_UNAVAILABLE);
        }
        if (!Boolean.TRUE.equals(member.get(activeField))) {
            throw new ApiException(AuthErrorCode.USER_INACTIVE);
        }
        return member;
    }

    record InviteeDetails(String name, String studentId) {
    }

    String reserve(String userId, String tokenHash, SendType type, Instant now, Instant leaseUntil, Instant retryAt) {
        requireSettings();
        DocumentReference memberRef = firestore.collection(usersCollection).document(userId);
        DocumentReference invitationRef = firestore.collection(COLLECTION).document(tokenHash);
        Timestamp createdAt = timestamp(now);
        Timestamp leaseAt = timestamp(leaseUntil);

        return FirestoreFutures.runTransaction(firestore, transaction -> {
            DocumentSnapshot member = transaction.get(memberRef).get();
            if (!member.exists()) {
                throw new ApiException(AuthErrorCode.USER_NOT_FOUND);
            }
            if (!Boolean.TRUE.equals(member.get(activeField)) || isDeletingOrDeleted(member)) {
                throw new ApiException(AuthErrorCode.USER_INACTIVE);
            }
            if (member.get(googleSubjectField) != null) {
                throw new ApiException(AuthErrorCode.USER_ALREADY_LINKED);
            }
            String recipient = IdentityNormalizer.email(member.get("email") instanceof String email ? email : null);
            if (recipient == null) {
                throw new IllegalStateException("회원의 초대 메일 수신 주소가 올바르지 않습니다.");
            }

            if (type == SendType.RESEND) {
                checkResendReservation(transaction, member, userId, createdAt);
            } else if (member.get("pendingInvitationKey") != null || member.get("activeInvitationKey") != null) {
                throw new IllegalStateException("이미 초대 링크가 발급되었거나 발송을 준비 중입니다.");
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

    /** 같은 회원의 발송 요청을 직렬화한다. 만료된 예약을 교체해도 활성 링크는 유지한다. */
    private void checkResendReservation(Transaction transaction, DocumentSnapshot member, String userId, Timestamp now)
            throws ExecutionException, InterruptedException {
        Timestamp retryAt = member.getTimestamp("invitationRetryAt");
        if (retryAt != null && retryAt.compareTo(now) > 0) {
            throw new ApiException(AuthErrorCode.INVITATION_RESEND_TOO_SOON);
        }
        String pendingKey = member.getString("pendingInvitationKey");
        if (pendingKey == null) {
            return;
        }
        Timestamp lease = member.getTimestamp("invitationLeaseUntil");
        if (lease != null && lease.compareTo(now) > 0) {
            throw new ApiException(AuthErrorCode.INVITATION_RESEND_TOO_SOON);
        }
        DocumentReference pendingRef = firestore.collection(COLLECTION).document(pendingKey);
        DocumentSnapshot pending = transaction.get(pendingRef).get();
        if (!pending.exists()) {
            return;
        }
        if (!userId.equals(pending.get("userId")) || !"PENDING_SEND".equals(pending.get("status"))) {
            throw new IllegalStateException("회원의 발송 예약이 올바르지 않습니다.");
        }
        // 응답을 기록하지 못한 예약은 수락 여부 불명으로 남긴다.
        Map<String, Object> fields = new HashMap<>();
        fields.put("status", "REVOKED");
        fields.put("revokedAt", now);
        fields.put("deleteAfter", now);
        if ("PENDING".equals(pending.get("mailStatus"))) {
            fields.put("mailStatus", "UNKNOWN");
            fields.put("mailErrorCode", "MAIL_SEND_UNCONFIRMED");
            fields.put("mailStatusUpdatedAt", now);
        }
        transaction.update(pendingRef, fields);
    }

    /** 발송 성공이 확인된 예약만 활성화하며, 이전 링크 교체도 같은 트랜잭션에서 처리한다. */
    boolean complete(String userId, String tokenHash, String recipientEmail, String actorId,
                     SendType type, MailResult result, Instant now) {
        requireSettings();
        DocumentReference memberRef = firestore.collection(usersCollection).document(userId);
        DocumentReference invitationRef = firestore.collection(COLLECTION).document(tokenHash);
        DocumentReference logRef = firestore.collection("userChangeLogs")
                .document("log_" + UUID.randomUUID().toString().replace("-", ""));
        Timestamp recordedAt = timestamp(now);

        return FirestoreFutures.runTransaction(firestore, transaction -> {
            DocumentSnapshot invitation = transaction.get(invitationRef).get();
            DocumentSnapshot member = transaction.get(memberRef).get();
            if (!invitation.exists()) {
                return false;
            }
            if (!userId.equals(invitation.get("userId"))) {
                throw new IllegalStateException("초대 대상 회원 정보가 올바르지 않습니다.");
            }
            // DB 기록을 재시도해도 링크와 발송 이력이 중복 생성되지 않는다.
            if (!"PENDING_SEND".equals(invitation.get("status")) || !"PENDING".equals(invitation.get("mailStatus"))) {
                return isActiveInvitation(invitation, recordedAt)
                        && canConnect(member, recipientEmail) && tokenHash.equals(member.get("activeInvitationKey"));
            }

            boolean ownsReservation = member.exists() && tokenHash.equals(member.get("pendingInvitationKey"));
            boolean activate = result.status() == MailResult.Status.SENT && ownsReservation && canConnect(member, recipientEmail)
                    && (type == SendType.RESEND || member.get("activeInvitationKey") == null)
                    && member.get("invitationLeaseUntil") instanceof Timestamp lease && lease.compareTo(recordedAt) > 0;

            if (activate && type == SendType.RESEND) {
                findInvitation(transaction, member.getString("activeInvitationKey"), userId, "ACTIVE")
                        .ifPresent(link -> revoke(transaction, link, recordedAt));
            }
            transaction.update(invitationRef, resultFields(result, activate, ownsReservation, now));
            if (ownsReservation && result.status() != MailResult.Status.UNKNOWN) {
                Map<String, Object> memberFields = new HashMap<>();
                memberFields.put("pendingInvitationKey", null);
                memberFields.put("invitationLeaseUntil", null);
                memberFields.put("updatedAt", recordedAt);
                if (activate) {
                    memberFields.put("activeInvitationKey", tokenHash);
                }
                transaction.update(memberRef, memberFields);
            }
            if (result.status() == MailResult.Status.SENT && member.exists() && !isDeletingOrDeleted(member)) {
                boolean resend = type == SendType.RESEND;
                transaction.create(logRef, Map.of(
                        "type", resend ? "INVITATION_RESENT" : "INVITATION_SENT", "createdAt", recordedAt,
                        "actor", Map.of("type", "ADMIN", "userId", actorId),
                        "target", Map.of("userId", userId), "content", resend ? "초대 링크를 재발송함" : "초대 링크를 발송함"));
            }
            return activate;
        });
    }

    private Optional<DocumentReference> findInvitation(Transaction transaction, String key, String userId, String status)
            throws ExecutionException, InterruptedException {
        if (key == null) {
            return Optional.empty();
        }
        DocumentReference ref = firestore.collection(COLLECTION).document(key);
        DocumentSnapshot previous = transaction.get(ref).get();
        if (!previous.exists()) {
            return Optional.empty();
        }
        if (!userId.equals(previous.get("userId"))) {
            throw new IllegalStateException("기존 초대의 대상 회원 정보가 올바르지 않습니다.");
        }
        return status.equals(previous.get("status")) ? Optional.of(ref) : Optional.empty();
    }

    private void revoke(Transaction transaction, DocumentReference ref, Timestamp now) {
        transaction.update(ref, Map.of("status", "REVOKED", "revokedAt", now, "deleteAfter", now));
    }

    private boolean isActiveInvitation(DocumentSnapshot invitation, Timestamp now) {
        return invitation.exists() && "ACTIVE".equals(invitation.get("status"))
                && "SENT".equals(invitation.get("mailStatus"))
                && invitation.get("usedAt") == null && invitation.get("revokedAt") == null
                && invitation.get("expiresAt") instanceof Timestamp expiresAt && expiresAt.compareTo(now) > 0;
    }

    private boolean isDeletingOrDeleted(DocumentSnapshot member) {
        return "DELETING".equals(member.get("privacyState")) || "DELETED".equals(member.get("privacyState"));
    }

    private boolean canConnect(DocumentSnapshot member, String recipientEmail) {
        return member.exists() && Boolean.TRUE.equals(member.get(activeField)) && member.get(googleSubjectField) == null
                && !isDeletingOrDeleted(member)
                && member.get("email") instanceof String email && recipientEmail.equals(IdentityNormalizer.email(email));
    }

    private Map<String, Object> resultFields(MailResult result, boolean activate, boolean ownsReservation, Instant now) {
        Timestamp recordedAt = timestamp(now);
        Map<String, Object> fields = new HashMap<>();
        fields.put("mailStatus", result.status().name());
        fields.put("mailErrorCode", result.errorCode());
        fields.put("mailStatusUpdatedAt", recordedAt);
        switch (result.status()) {
            case SENT -> {
                Timestamp expiresAt = timestamp(now.plus(INVITATION_LIFETIME));
                fields.put("status", activate ? "ACTIVE" : "REVOKED");
                fields.put("sentAt", recordedAt);
                fields.put("expiresAt", expiresAt);
                fields.put("deleteAfter", activate ? expiresAt : recordedAt);
                if (!activate) {
                    fields.put("revokedAt", recordedAt);
                }
            }
            case FAILED -> {
                fields.put("status", "FAILED");
                fields.put("deleteAfter", recordedAt);
            }
            case UNKNOWN -> {
                // 수락 여부가 불확실한 링크는 활성화하거나 자동 재발송하지 않는다.
                fields.put("status", ownsReservation ? "PENDING_SEND" : "REVOKED");
                fields.put("deleteAfter", null);
                if (!ownsReservation) {
                    fields.put("revokedAt", recordedAt);
                }
            }
        }
        return fields;
    }

    private Map<String, Object> pendingFields(String userId, Timestamp now, Timestamp leaseUntil) {
        Map<String, Object> fields = new HashMap<>();
        fields.put("userId", userId);
        fields.put("status", "PENDING_SEND");
        fields.put("mailStatus", "PENDING");
        fields.put("mailErrorCode", null);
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

    private void requireSettings() {
        if (usersCollection.isBlank() || googleSubjectField.isBlank() || activeField.isBlank()) {
            throw new IllegalStateException("Firestore 회원 조회 설정이 비어 있습니다.");
        }
    }
}
