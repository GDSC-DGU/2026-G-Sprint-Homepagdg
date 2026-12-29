package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.recruit.FirestoreRecruitmentRepository;
import com.gdgocdgu.homepage.recruit.RecruitErrorCode;
import com.gdgocdgu.homepage.recruit.applicant.ResultChangeResponse.SkipReason;
import com.gdgocdgu.homepage.recruit.applicant.ResultChangeResponse.Skipped;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.FieldMask;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.regex.Pattern;
import org.springframework.stereotype.Repository;

/**
 * {@link ApplicantReviewRepository}의 Firestore 구현. 필드는 backend/docs/rct-data-model.md 3-1 · 3-5 ~ 3-7과 같다.
 * 결과 변경과 전형 확정은 모두 회차 문서를 트랜잭션에서 읽으므로, 동시에 실행돼도 확정된 전형의 결과는 바뀌지 않는다.
 */
@Repository
class FirestoreApplicantReviewRepository implements ApplicantReviewRepository {

    /** 서버가 만드는 지원서 ID 모양. 경로 구분자 같은 문자가 문서 경로에 들어가지 않게 한다. */
    private static final Pattern AID = Pattern.compile("a_[A-Za-z0-9]{1,40}");

    private static final String INTERVIEW_CLEARED = "서류 합격 취소";

    private final Firestore firestore;

    FirestoreApplicantReviewRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public void saveReview(String aid, String memo, Integer manualScore, AuthenticatedMember reviewer, Instant now) {
        FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot app = AID.matcher(aid).matches() ? tx.get(applicationRef(aid)).get() : null;
            if (app == null || !isActive(app)) {
                throw new ApiException(CommonErrorCode.NOT_FOUND, "지원서를 찾을 수 없습니다.");
            }
            Map<String, Object> review = new HashMap<>();
            review.put("reviewerName", reviewer.name());
            review.put("memo", memo);
            review.put("manualScore", manualScore);
            review.put("updatedAt", timestamp(now));
            tx.set(app.getReference().collection("reviews").document(reviewer.userId()), review);
            return null;
        });
    }

    @Override
    public List<Skipped> changeResults(String rid, Stage stage, Map<String, StageResult> changes,
            AuthenticatedMember actor, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            if (locks(readRecruitment(tx, rid)).get(stage).locked()) {
                throw new ApiException(RecruitErrorCode.STAGE_CONFIRMED,
                        "확정된 전형은 결과를 바꿀 수 없습니다. 확정을 해제해주세요.");
            }
            Map<String, DocumentSnapshot> apps = readApplications(tx, changes.keySet());

            Timestamp at = timestamp(now);
            List<Skipped> skipped = new ArrayList<>();
            changes.forEach((aid, result) -> {
                DocumentSnapshot app = apps.get(aid);
                if (app == null || !isActive(app) || !rid.equals(app.getString("rid"))) {
                    skipped.add(new Skipped(aid, SkipReason.NOT_FOUND));
                    return;
                }
                Map<Stage, StageState> stages = FirestoreApplicantRepository.stages(app);
                SkipReason reason = skipReason(stages, stage);
                if (reason != null) {
                    skipped.add(new Skipped(aid, reason));
                    return;
                }
                StageResult before = stages.get(stage).result();
                if (before == result) {
                    return;
                }
                Map<String, Object> fields = new HashMap<>();
                fields.put("stages." + stage + ".result", result.name());
                fields.put("updatedAt", at);
                if (stage == Stage.DOCUMENT && before == StageResult.PASS) {
                    // 면접은 서류 합격자만 대상이다. 합격을 거두면 면접 결과와 일정도 비운다.
                    fields.put("stages.INTERVIEW.result", StageResult.PENDING.name());
                    fields.put("stages.INTERVIEW.interview", null);
                }
                tx.update(app.getReference(), fields);
                addHistory(tx, app.getReference(), "RESULT_CHANGED", stage, before.name(), result.name(), null,
                        actor, at);
                if (stage == Stage.DOCUMENT && before == StageResult.PASS) {
                    addClearedInterviewHistory(tx, app, stages.get(Stage.INTERVIEW).result(), actor, at);
                }
            });
            return skipped;
        });
    }

    /** 서류 합격을 거두며 함께 지운 면접 결과와 일정도 이전 값을 이력에 남긴다. */
    private static void addClearedInterviewHistory(Transaction tx, DocumentSnapshot app, StageResult before,
            AuthenticatedMember actor, Timestamp at) {
        if (before != StageResult.PENDING) {
            addHistory(tx, app.getReference(), "RESULT_CHANGED", Stage.INTERVIEW, before.name(),
                    StageResult.PENDING.name(), INTERVIEW_CLEARED, actor, at);
        }
        if (app.get("stages.INTERVIEW.interview") != null) {
            Timestamp startAt = app.getTimestamp("stages.INTERVIEW.interview.startAt");
            addHistory(tx, app.getReference(), "INTERVIEW_SCHEDULED", Stage.INTERVIEW,
                    startAt == null ? null
                            : KstTime.format(Instant.ofEpochSecond(startAt.getSeconds(), startAt.getNanos())),
                    "삭제", INTERVIEW_CLEARED, actor, at);
        }
    }

    /** 면접 결과 메일까지 나간 지원자는 서류 메일이 실패했더라도 서류 결과를 되돌리지 않는다. */
    private static SkipReason skipReason(Map<Stage, StageState> stages, Stage stage) {
        if (stages.get(stage).resultFixed() || stages.get(Stage.INTERVIEW).resultFixed()) {
            return SkipReason.RESULT_FIXED;
        }
        if (stage == Stage.INTERVIEW && stages.get(Stage.DOCUMENT).result() != StageResult.PASS) {
            return SkipReason.NOT_ELIGIBLE;
        }
        return null;
    }

    @Override
    public StageLock lock(String rid, Stage stage, AuthenticatedMember actor, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentSnapshot recruitment = readRecruitment(tx, rid);
            Map<Stage, StageLock> locks = locks(recruitment);
            if (locks.get(stage).locked()) {
                return locks.get(stage);
            }
            if (stage == Stage.DOCUMENT
                    && !FirestoreRecruitmentRepository.toRecruitment(recruitment).applyState(now).isClosed()) {
                throw new ApiException(RecruitErrorCode.RECRUITMENT_NOT_CLOSED);
            }
            if (stage == Stage.INTERVIEW && !locks.get(Stage.DOCUMENT).locked()) {
                throw new ApiException(RecruitErrorCode.RESULTS_INCOMPLETE, "서류 결과를 먼저 확정해주세요.");
            }
            List<ApplicantSummary> applicants = readInStage(tx, rid, stage);
            if (applicants.stream().anyMatch(a -> a.stages().get(stage).result() == StageResult.PENDING)) {
                throw new ApiException(RecruitErrorCode.RESULTS_INCOMPLETE);
            }

            Timestamp at = timestamp(now);
            tx.update(recruitmentRef(rid), lockFields(stage, true, at, actor, null));
            for (ApplicantSummary applicant : applicants) {
                DocumentReference ref = applicationRef(applicant.aid());
                if (stage == Stage.DOCUMENT && applicant.isIn(Stage.INTERVIEW)) {
                    tx.update(ref, Map.of("currentStage", Stage.INTERVIEW.name(), "updatedAt", at));
                }
                addHistory(tx, ref, "STAGE_CONFIRMED", stage, null, null, null, actor, at);
            }
            return StageLock.lockedBy(actor.name(), now);
        });
    }

    @Override
    public StageLock unlock(String rid, Stage stage, String reason, AuthenticatedMember actor, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            Map<Stage, StageLock> locks = locks(readRecruitment(tx, rid));
            if (!locks.get(stage).locked()) {
                return StageLock.UNLOCKED;
            }
            if (stage == Stage.DOCUMENT && locks.get(Stage.INTERVIEW).locked()) {
                throw new ApiException(RecruitErrorCode.STAGE_CONFIRMED, "면접 결과 확정을 먼저 해제해주세요.");
            }
            List<ApplicantSummary> applicants = readInStage(tx, rid, stage);

            Timestamp at = timestamp(now);
            tx.update(recruitmentRef(rid), lockFields(stage, false, at, actor, reason));
            for (ApplicantSummary applicant : applicants) {
                DocumentReference ref = applicationRef(applicant.aid());
                // 결과 메일을 받은 지원자는 해제해도 결과가 고정이라 면접 단계에 그대로 둔다.
                if (stage == Stage.DOCUMENT && applicant.isIn(Stage.INTERVIEW)
                        && !applicant.stages().get(Stage.DOCUMENT).resultFixed()) {
                    tx.update(ref, Map.of("currentStage", Stage.DOCUMENT.name(), "updatedAt", at));
                }
                addHistory(tx, ref, "STAGE_UNLOCKED", stage, null, null, reason, actor, at);
            }
            return StageLock.UNLOCKED;
        });
    }

    private DocumentSnapshot readRecruitment(Transaction tx, String rid)
            throws ExecutionException, InterruptedException {
        DocumentSnapshot recruitment = tx.get(recruitmentRef(rid)).get();
        if (!recruitment.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차가 없습니다.");
        }
        return recruitment;
    }

    private static Map<Stage, StageLock> locks(DocumentSnapshot recruitment) {
        return FirestoreApplicantRepository.locks(recruitment);
    }

    /** 답변처럼 큰 필드는 읽지 않는다. ID 모양이 틀린 것은 결과에 넣지 않는다. */
    private Map<String, DocumentSnapshot> readApplications(Transaction tx, Iterable<String> aids)
            throws ExecutionException, InterruptedException {
        List<DocumentReference> refs = new ArrayList<>();
        for (String aid : aids) {
            if (AID.matcher(aid).matches()) {
                refs.add(applicationRef(aid));
            }
        }
        Map<String, DocumentSnapshot> apps = new HashMap<>();
        if (!refs.isEmpty()) {
            for (DocumentSnapshot app : tx.getAll(refs.toArray(DocumentReference[]::new),
                    FieldMask.of("rid", "deleted", "stages")).get()) {
                apps.put(app.getId(), app);
            }
        }
        return apps;
    }

    /** 확정은 빠진 지원자가 없어야 하므로, 목록과 달리 저장 구조가 깨진 지원서가 있으면 실패한다. */
    private List<ApplicantSummary> readInStage(Transaction tx, String rid, Stage stage)
            throws ExecutionException, InterruptedException {
        return tx.get(firestore.collection(FirestoreApplicantRepository.APPLICATIONS)
                        .whereEqualTo("rid", rid)
                        .whereEqualTo("deleted", false)
                        .select(FirestoreApplicantRepository.SUMMARY_FIELDS))
                .get().getDocuments().stream()
                .map(FirestoreApplicantRepository::toSummary)
                .filter(applicant -> applicant.isIn(stage))
                .toList();
    }

    private static Map<String, Object> lockFields(Stage stage, boolean confirmed, Timestamp at,
            AuthenticatedMember actor, String unlockedReason) {
        String path = "stages." + stage;
        Map<String, Object> fields = new HashMap<>();
        fields.put(path + ".confirmed", confirmed);
        fields.put(path + ".confirmedAt", confirmed ? at : null);
        fields.put(path + ".confirmedBy", confirmed ? actor.userId() : null);
        fields.put(path + ".confirmedByName", confirmed ? actor.name() : null);
        fields.put(path + ".unlockedReason", unlockedReason);
        fields.put("updatedAt", at);
        fields.put("updatedBy", actor.userId());
        return fields;
    }

    private static void addHistory(Transaction tx, DocumentReference application, String action, Stage stage,
            String before, String after, String reason, AuthenticatedMember actor, Timestamp at) {
        Map<String, Object> entry = new HashMap<>();
        entry.put("action", action);
        entry.put("stage", stage.name());
        entry.put("before", before);
        entry.put("after", after);
        entry.put("reason", reason);
        entry.put("actorUserId", actor.userId());
        entry.put("actorName", actor.name());
        entry.put("at", at);
        tx.create(application.collection("history").document(), entry);
    }

    private static boolean isActive(DocumentSnapshot app) {
        return app.exists() && !Boolean.TRUE.equals(app.getBoolean("deleted"));
    }

    private DocumentReference recruitmentRef(String rid) {
        return firestore.collection(FirestoreApplicantRepository.RECRUITMENTS).document(rid);
    }

    private DocumentReference applicationRef(String aid) {
        return firestore.collection(FirestoreApplicantRepository.APPLICATIONS).document(aid);
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
