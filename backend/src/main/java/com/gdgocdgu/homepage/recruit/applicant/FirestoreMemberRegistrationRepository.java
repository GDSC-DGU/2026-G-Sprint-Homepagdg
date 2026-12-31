package com.gdgocdgu.homepage.recruit.applicant;

import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.AID;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.addHistory;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.isActive;
import static com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments.timestamp;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.recruit.FirestoreRecruitmentRepository;
import com.gdgocdgu.homepage.recruit.RecruitErrorCode;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Repository;

/** {@link MemberRegistrationRepository}의 Firestore 구현. 필드는 backend/docs/rct-data-model.md 3-1 · 3-5 · 3-7과 같다. */
@Repository
class FirestoreMemberRegistrationRepository implements MemberRegistrationRepository {

    private static final String CREATED = MemberRegistrationResponse.Status.CREATED.name();
    private static final String ALREADY_MEMBER = MemberRegistrationResponse.Status.ALREADY_MEMBER.name();

    private final Firestore firestore;
    private final String usersCollection;
    private final String googleSubjectField;
    private final String userActiveField;

    FirestoreMemberRegistrationRepository(Firestore firestore,
            @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
            @Value("${AUTH_GOOGLE_SUB_FIELD:}") String googleSubjectField,
            @Value("${AUTH_USER_ACTIVE_FIELD:}") String userActiveField) {
        this.firestore = firestore;
        this.usersCollection = usersCollection;
        this.googleSubjectField = googleSubjectField;
        this.userActiveField = userActiveField;
    }

    @Override
    public int requireConfirmedCohort(String rid) {
        DocumentSnapshot recruitment = FirestoreFutures.await(recruitmentRef(rid).get());
        if (!recruitment.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차가 없습니다.");
        }
        if (!interviewConfirmed(recruitment)) {
            throw new ApiException(RecruitErrorCode.STAGE_NOT_CONFIRMED);
        }
        return FirestoreRecruitmentRepository.toRecruitment(recruitment).cohort();
    }

    @Override
    public Optional<Candidate> find(String rid, String aid) {
        if (!AID.matcher(aid).matches()) {
            return Optional.empty();
        }
        List<DocumentSnapshot> docs = FirestoreFutures.await(firestore.getAll(recruitmentRef(rid), applicationRef(aid)));
        DocumentSnapshot app = docs.get(1);
        if (!isActive(app) || !rid.equals(app.getString("rid"))) {
            return Optional.empty();
        }
        Map<Stage, StageState> stages = FirestoreApplicantRepository.stages(app);
        return Optional.of(new Candidate(
                app.getString("applicant.name"),
                app.getString("applicant.studentId"),
                app.getString("applicant.email"),
                stages.values().stream().allMatch(stage -> stage.result() == StageResult.PASS),
                interviewConfirmed(docs.get(0)),
                CREATED.equals(app.getString("member.status")),
                app.getString("member.userId")));
    }

    @Override
    public Optional<ExistingMember> findExisting(String studentId, String email) {
        return findUser("studentId", studentId)
                .map(user -> new ExistingMember(user.getId(), needsInvitation(user)))
                // 이메일만 같으면 다른 사람일 수 있으므로 초대를 권하지 않는다.
                .or(() -> findUser("email", email).map(user -> new ExistingMember(user.getId(), false)));
    }

    /** 회원 저장과 초대 발송 사이에 끊기면 활성 초대가 없는 회원이 남는다. */
    private boolean needsInvitation(DocumentSnapshot user) {
        return Boolean.TRUE.equals(user.get(userActiveField)) && user.get(googleSubjectField) == null
                && user.get("activeInvitationKey") == null;
    }

    private Optional<QueryDocumentSnapshot> findUser(String field, String value) {
        return FirestoreFutures.await(firestore.collection(usersCollection)
                        .whereEqualTo(field, value).limit(1).get())
                .getDocuments().stream().findFirst();
    }

    @Override
    public void record(String rid, MemberRegistrationResponse.Item item, String history, AuthenticatedMember actor,
            Instant now) {
        FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot app = tx.get(applicationRef(item.aid())).get();
            DocumentSnapshot recruitment = tx.get(recruitmentRef(rid)).get();
            // 회원을 만드는 사이 지원서가 삭제됐어도 회원은 이미 있으므로 결과를 남긴다.
            if (!app.exists() || !isNews(app, item)) {
                return null;
            }
            Timestamp at = timestamp(now);
            Map<String, Object> member = new HashMap<>();
            member.put("status", item.status().name());
            member.put("userId", item.userId());
            member.put("registeredAt", at);
            member.put("reason", item.reason());
            tx.update(app.getReference(), "member", member, "updatedAt", at);
            if (recruitment.exists() && !Boolean.TRUE.equals(recruitment.getBoolean("membersRegistered"))) {
                tx.update(recruitment.getReference(), "membersRegistered", true);
            }
            addHistory(tx, app.getReference(), "MEMBER_REGISTERED", null, null, history, null, actor, at);
            return null;
        });
    }

    private static boolean isNews(DocumentSnapshot app, MemberRegistrationResponse.Item item) {
        String recorded = app.getString("member.status");
        if (recorded == null) {
            return true;
        }
        boolean sameUser = Objects.equals(app.getString("member.userId"), item.userId());
        String status = item.status().name();
        return !CREATED.equals(recorded) && !(sameUser && (status.equals(recorded) || status.equals(ALREADY_MEMBER)));
    }

    private static boolean interviewConfirmed(DocumentSnapshot recruitment) {
        return recruitment.exists() && FirestoreApplicantRepository.locks(recruitment).get(Stage.INTERVIEW).locked();
    }

    private DocumentReference recruitmentRef(String rid) {
        return firestore.collection(FirestoreApplicantRepository.RECRUITMENTS).document(rid);
    }

    private DocumentReference applicationRef(String aid) {
        return firestore.collection(FirestoreApplicantRepository.APPLICATIONS).document(aid);
    }
}
