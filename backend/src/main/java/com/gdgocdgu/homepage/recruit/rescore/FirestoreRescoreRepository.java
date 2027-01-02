package com.gdgocdgu.homepage.recruit.rescore;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.recruit.RecruitErrorCode;
import com.gdgocdgu.homepage.recruit.applicant.ApplicationDocuments;
import com.gdgocdgu.homepage.recruit.applicant.Stage;
import com.gdgocdgu.homepage.recruit.scoring.ScoringPendingFields;
import com.gdgocdgu.homepage.recruit.scoring.ScoringPrecheck;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.util.Map;
import java.util.function.Function;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/**
 * {@link RescoreRepository}의 Firestore 구현. 경로와 필드는 backend/docs/rct-data-model.md 3-1 · 3-5와 같다
 * ({@code applications/{aid}.rid · deleted · currentStage · stages.DOCUMENT.resultFixed · scoring},
 * {@code recruitments/{rid}.currentCriteriaVersion · stages.DOCUMENT.confirmed}).
 * 읽는 문서는 지원서, 회차(서류 전형 확정 여부 포함), 현재 평가 기준, 지원서의 폼 4개다.
 * 문서 내용은 예외 메시지에 싣지 않고 경로와 필드 이름만 남긴다.
 */
@Repository
class FirestoreRescoreRepository implements RescoreRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreRescoreRepository.class);

    private static final String APPLICATIONS = "applications";
    private static final String RECRUITMENTS = "recruitments";

    private final Firestore firestore;

    FirestoreRescoreRepository(@Lazy Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public int requestRescore(String aid, AuthenticatedMember actor) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentReference appRef = firestore.collection(APPLICATIONS).document(aid);
            DocumentSnapshot app = tx.get(appRef).get();
            if (!app.exists() || Boolean.TRUE.equals(strict(app, "deleted", doc -> doc.getBoolean("deleted")))) {
                throw new ApiException(CommonErrorCode.NOT_FOUND, "지원서를 찾을 수 없습니다.");
            }
            String rid = strict(app, "rid", doc -> doc.getString("rid"));
            if (rid == null || rid.isBlank()) {
                throw new IllegalStateException(APPLICATIONS + "/" + aid + " 에 rid 가 없습니다.");
            }
            DocumentSnapshot recruitment = tx.get(firestore.collection(RECRUITMENTS).document(rid)).get();
            if (!recruitment.exists()) {
                throw new IllegalStateException(APPLICATIONS + "/" + aid + " 의 회차 문서가 없습니다.");
            }

            // 서류 전형이 확정되면 점수가 바뀌지 않도록 막는다: 회차 단위 확정(RCT-020), 지원서의 서류 결과 고정(메일 발송),
            // 이미 면접 단계로 넘어간 지원서.
            if (Boolean.TRUE.equals(strict(recruitment, "stages.DOCUMENT.confirmed",
                            doc -> doc.getBoolean("stages.DOCUMENT.confirmed")))
                    || Boolean.TRUE.equals(strict(app, "stages.DOCUMENT.resultFixed",
                            doc -> doc.getBoolean("stages.DOCUMENT.resultFixed")))
                    || "INTERVIEW".equals(strict(app, "currentStage", doc -> doc.getString("currentStage")))) {
                throw new ApiException(RecruitErrorCode.STAGE_CONFIRMED);
            }
            Long current = strict(recruitment, "currentCriteriaVersion", doc -> doc.getLong("currentCriteriaVersion"));
            if (current == null || current < 1) {
                throw new ApiException(RecruitErrorCode.CRITERIA_NOT_READY);
            }
            // 현재 버전으로 이미 줄 서 있거나 채점 중이면 거절한다. 이전 버전으로 진행 중이면 덮어써서 다시 시작한다.
            // scoring 필드가 깨져 있으면 진행 중이 아닌 것으로 보고 덮어써서 고친다.
            String status = lenient(app, doc -> doc.getString("scoring.status"));
            Long storedVersion = lenient(app, doc -> doc.getLong("scoring.criteriaVersion"));
            if (("PENDING".equals(status) || "RUNNING".equals(status)) && current.equals(storedVersion)) {
                throw new ApiException(RecruitErrorCode.SCORING_IN_PROGRESS);
            }

            // 채점해도 반드시 실패하면 기존 점수를 지우지 않고 거절한다.
            String error = ScoringPrecheck.findError(firestore, tx, app, current.intValue()).orElse(null);
            if (error != null) {
                log.warn("재채점할 수 없는 지원서: aid={}, criteriaVersion={}, error={}", aid, current, error);
                throw ScoringPrecheck.FORM_QUESTION_NOT_FOUND.equals(error)
                        ? new ApiException(RecruitErrorCode.CRITERIA_QUESTION_MISMATCH,
                                "지원서를 낸 지원폼에 현재 평가 기준의 문항이 없어 재채점할 수 없습니다.")
                        : new ApiException(RecruitErrorCode.RESCORE_NOT_POSSIBLE);
            }

            // PENDING 진입은 RCT-031 · 채점 재시도와 같은 필드(ScoringPendingFields)를 쓴다. 새 runId는 RCT-028이 시작할 때
            // 기록하므로 runId는 비워 두고, 이전 실행의 결과는 버전과 runId 두 가지로 버려진다. 이전 버전의 점수가
            // 새 버전 점수처럼 보이지 않도록 이전 결과도 비운다.
            Timestamp now = Timestamp.now();
            Map<String, Object> fields = ScoringPendingFields.of(now);
            fields.putAll(ScoringPendingFields.clearedResult());
            fields.put("scoring.criteriaVersion", current);
            fields.put("scoring.startedAt", null);
            fields.put("scoring.attempts", 0);
            fields.put("scoring.error", null);
            fields.put("updatedAt", now);
            tx.update(appRef, fields);
            ApplicationDocuments.addHistory(tx, appRef, "RESCORE_REQUESTED", Stage.DOCUMENT, null, null, null, actor, now);
            return current.intValue();
        });
    }

    /** 필드 타입이 맞지 않으면 문서 경로와 필드 이름만 담은 IllegalStateException(500)을 던진다. */
    private static <T> T strict(DocumentSnapshot doc, String field, Function<DocumentSnapshot, T> read) {
        try {
            return read.apply(doc);
        } catch (RuntimeException e) {
            throw new IllegalStateException(doc.getReference().getPath() + " 의 필드 " + field + " 가 올바르지 않습니다.");
        }
    }

    /** 필드 타입이 맞지 않으면 없는 값(null)으로 본다. */
    private static <T> T lenient(DocumentSnapshot doc, Function<DocumentSnapshot, T> read) {
        try {
            return read.apply(doc);
        } catch (RuntimeException e) {
            return null;
        }
    }
}
