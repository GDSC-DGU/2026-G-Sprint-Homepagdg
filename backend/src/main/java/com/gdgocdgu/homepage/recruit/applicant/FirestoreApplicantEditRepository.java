package com.gdgocdgu.homepage.recruit.applicant;

import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.AID;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.addHistory;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.interviewText;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.isActive;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.timestamp;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import com.gdgocdgu.homepage.recruit.ApplicationKeyGenerator;
import com.gdgocdgu.homepage.recruit.FirestoreApplicationKeyRepository;
import com.gdgocdgu.homepage.recruit.RecruitErrorCode;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;

/** {@link ApplicantEditRepository}의 Firestore 구현. 필드는 backend/docs/rct-data-model.md 3-4 · 3-5 · 3-7과 같다. */
@Repository
class FirestoreApplicantEditRepository implements ApplicantEditRepository {

    private static final String INTERVIEW = "stages.INTERVIEW.interview";

    private final Firestore firestore;
    private final ApplicationKeyGenerator keyGenerator;
    private final String usersCollection;
    private final String userActiveField;

    FirestoreApplicantEditRepository(Firestore firestore, ApplicationKeyGenerator keyGenerator,
            @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
            @Value("${AUTH_USER_ACTIVE_FIELD:}") String userActiveField) {
        this.firestore = firestore;
        this.keyGenerator = keyGenerator;
        this.usersCollection = usersCollection;
        this.userActiveField = userActiveField;
    }

    @Override
    public boolean saveInterview(String aid, InterviewSchedule schedule, AuthenticatedMember actor, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot app = readActive(tx, aid);
            Map<Stage, StageState> stages = FirestoreApplicantRepository.stages(app);
            if (stages.get(Stage.DOCUMENT).result() != StageResult.PASS) {
                throw new ApiException(RecruitErrorCode.NOT_ELIGIBLE);
            }
            if (stages.get(Stage.INTERVIEW).resultFixed()) {
                throw new ApiException(RecruitErrorCode.RESULT_FIXED);
            }
            requireActiveAdmins(tx, schedule.interviewerIds());
            requireFreeSlot(tx, app, schedule);

            boolean scheduled = app.get(INTERVIEW) != null;
            boolean timeOrPlaceChanged = !schedule.startAt().equals(instant(app.getTimestamp(INTERVIEW + ".startAt")))
                    || !Objects.equals(schedule.location(), app.getString(INTERVIEW + ".location"));
            boolean interviewersChanged =
                    !new HashSet<>(schedule.interviewerIds()).equals(interviewerIds(app));
            Long durationMin = app.getLong(INTERVIEW + ".durationMin");
            boolean durationChanged = durationMin == null || durationMin != schedule.durationMin();
            if (scheduled && !timeOrPlaceChanged && !interviewersChanged && !durationChanged) {
                return false;
            }

            Timestamp at = timestamp(now);
            Map<String, Object> interview = new HashMap<>();
            interview.put("startAt", timestamp(schedule.startAt()));
            interview.put("endAt", timestamp(schedule.endAt()));
            interview.put("durationMin", schedule.durationMin());
            interview.put("location", schedule.location());
            interview.put("interviewerIds", schedule.interviewerIds());
            tx.update(app.getReference(), INTERVIEW, interview, "updatedAt", at);

            boolean onlyInterviewers = scheduled && !timeOrPlaceChanged && !durationChanged;
            addHistory(tx, app.getReference(), "INTERVIEW_SCHEDULED", Stage.INTERVIEW,
                    onlyInterviewers ? null : interviewText(app),
                    onlyInterviewers ? "면접관 변경"
                            : interviewText(schedule.startAt(), schedule.durationMin(), schedule.location()),
                    null, actor, at);
            return scheduled && timeOrPlaceChanged
                    && "SENT".equals(stages.get(Stage.DOCUMENT).mailStatus());
        });
    }

    private void requireActiveAdmins(Transaction tx, List<String> userIds)
            throws ExecutionException, InterruptedException {
        if (usersCollection.isBlank() || userActiveField.isBlank()) {
            throw new IllegalStateException("Firestore 회원 조회 설정이 비어 있습니다.");
        }
        DocumentReference[] refs = userIds.stream()
                .map(firestore.collection(usersCollection)::document)
                .toArray(DocumentReference[]::new);
        for (DocumentSnapshot user : tx.getAll(refs).get()) {
            if (!user.exists() || !Boolean.TRUE.equals(user.get(userActiveField))
                    || !"ADMIN".equals(user.get("role"))) {
                throw new ApiException(CommonErrorCode.VALIDATION_FAILED, "활성 운영진만 면접관으로 지정할 수 있습니다.");
            }
        }
    }

    /**
     * 회차의 지원서를 트랜잭션에서 읽으므로 같은 면접관의 일정 두 개를 동시에 저장해도 한쪽은 겹침으로 거절된다.
     * 수백 건 이하라 같음 조건으로만 읽고(인덱스 불필요) 면접관과 시간은 메모리에서 본다.
     */
    private void requireFreeSlot(Transaction tx, DocumentSnapshot app, InterviewSchedule schedule)
            throws ExecutionException, InterruptedException {
        List<? extends DocumentSnapshot> others = tx.get(
                firestore.collection(FirestoreApplicantRepository.APPLICATIONS)
                        .whereEqualTo("rid", app.getString("rid"))
                        .whereEqualTo("deleted", false)
                        .select(INTERVIEW)).get().getDocuments();
        for (DocumentSnapshot other : others) {
            Instant start = instant(other.getTimestamp(INTERVIEW + ".startAt"));
            Instant end = instant(other.getTimestamp(INTERVIEW + ".endAt"));
            if (!other.getId().equals(app.getId()) && start != null && end != null
                    && schedule.overlaps(start, end)
                    && interviewerIds(other).stream().anyMatch(schedule.interviewerIds()::contains)) {
                throw new ApiException(RecruitErrorCode.SLOT_CONFLICT);
            }
        }
    }

    @Override
    public void changeEmail(String aid, String email, AuthenticatedMember actor, Instant now) {
        FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot app = readActive(tx, aid);
            String current = app.getString("applicant.email");
            if (email.equals(current)) {
                return null;
            }
            DocumentSnapshot newKey = tx.get(keyRef(app, keyGenerator.emailKey(email))).get();
            if (newKey.exists() && !aid.equals(newKey.getString("aid"))) {
                throw new ApiException(RecruitErrorCode.APPLICATION_DUPLICATED, "이미 다른 지원서에 등록된 이메일입니다.");
            }
            String normalized = IdentityNormalizer.email(current);
            DocumentSnapshot oldKey = normalized == null || normalized.equals(email) ? null
                    : tx.get(keyRef(app, keyGenerator.emailKey(normalized))).get();

            Timestamp at = timestamp(now);
            deleteOwnKey(tx, oldKey, aid);
            tx.set(newKey.getReference(), Map.of("aid", aid, "createdAt", at));
            tx.update(app.getReference(), "applicant.email", email, "updatedAt", at);
            addHistory(tx, app.getReference(), "EMAIL_CHANGED", null, maskEmail(current), maskEmail(email), null,
                    actor, at);
            return null;
        });
    }

    @Override
    public void delete(String aid, String reason, AuthenticatedMember actor, Instant now) {
        FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot app = readActive(tx, aid);
            if (FirestoreApplicantRepository.registered(app)) {
                throw new ApiException(RecruitErrorCode.ALREADY_REGISTERED);
            }
            String studentId = IdentityNormalizer.studentId(app.getString("applicant.studentId"));
            String email = IdentityNormalizer.email(app.getString("applicant.email"));
            DocumentSnapshot studentIdKey = studentId == null ? null
                    : tx.get(keyRef(app, keyGenerator.studentIdKey(studentId))).get();
            DocumentSnapshot emailKey = email == null ? null
                    : tx.get(keyRef(app, keyGenerator.emailKey(email))).get();

            Timestamp at = timestamp(now);
            deleteOwnKey(tx, studentIdKey, aid);
            deleteOwnKey(tx, emailKey, aid);
            tx.update(app.getReference(), Map.of("deleted", true, "deletedAt", at, "deletedBy", actor.userId(),
                    "deleteReason", reason, "updatedAt", at));
            addHistory(tx, app.getReference(), "DELETED", null, null, null, reason, actor, at);
            return null;
        });
    }

    private DocumentSnapshot readActive(Transaction tx, String aid) throws ExecutionException, InterruptedException {
        DocumentSnapshot app = AID.matcher(aid).matches()
                ? tx.get(firestore.collection(FirestoreApplicantRepository.APPLICATIONS).document(aid)).get() : null;
        if (app == null || !isActive(app)) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "지원서를 찾을 수 없습니다.");
        }
        return app;
    }

    private DocumentReference keyRef(DocumentSnapshot app, String keyId) {
        return firestore.collection(FirestoreApplicantRepository.RECRUITMENTS)
                .document(Objects.requireNonNull(app.getString("rid"), "rid"))
                .collection(FirestoreApplicationKeyRepository.COLLECTION).document(keyId);
    }

    /** 다른 지원서의 키는 지우지 않는다. */
    private static void deleteOwnKey(Transaction tx, DocumentSnapshot key, String aid) {
        if (key != null && key.exists() && aid.equals(key.getString("aid"))) {
            tx.delete(key.getReference());
        }
    }

    /** 앞 두 글자와 도메인만 남긴다. 예: ho***@dgu.ac.kr */
    static String maskEmail(String email) {
        if (email == null) {
            return null;
        }
        int at = email.indexOf('@');
        // 아이디가 두 글자 이하면 원문이 다 드러나므로 모두 가린다.
        return at < 0 ? "***" : (at <= 2 ? "" : email.substring(0, 2)) + "***" + email.substring(at);
    }

    private static Set<String> interviewerIds(DocumentSnapshot app) {
        Set<String> ids = new HashSet<>();
        if (app.get(INTERVIEW + ".interviewerIds") instanceof List<?> list) {
            list.forEach(id -> ids.add(String.valueOf(id)));
        }
        return ids;
    }

    private static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
    }
}
