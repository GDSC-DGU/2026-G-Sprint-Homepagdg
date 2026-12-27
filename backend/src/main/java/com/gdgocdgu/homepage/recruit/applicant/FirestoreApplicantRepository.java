package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.recruit.SubmittedAnswer;
import com.google.api.core.ApiFuture;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QuerySnapshot;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Repository;

/**
 * {@link ApplicantRepository}의 Firestore 구현. 필드 이름은 backend/docs/rct-data-model.md 3-1 · 3-5 ~ 3-7과 같다.
 * 저장 구조가 깨진 문서는 상세에서는 예외로, 목록에서는 로그로 알린다. 어느 쪽도 개인정보는 남기지 않는다.
 */
@Repository
class FirestoreApplicantRepository implements ApplicantRepository {

    private static final Logger log = LoggerFactory.getLogger(FirestoreApplicantRepository.class);

    static final String APPLICATIONS = "applications";
    static final String RECRUITMENTS = "recruitments";

    /** 목록은 답변과 채점 근거처럼 큰 필드를 빼고 읽는다. */
    static final String[] SUMMARY_FIELDS = {
            "applicant", "track", "submittedAt", "scoring.status", "scoring.totalScore", "stages", "member"
    };

    /** 회원이 있는 등록 결과. INVITATION_FAILED도 회원은 만들어진 상태다(RCT-027). */
    private static final Set<String> REGISTERED = Set.of("CREATED", "ALREADY_MEMBER", "INVITATION_FAILED");

    private final Firestore firestore;

    FirestoreApplicantRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public Optional<Map<Stage, StageLock>> findLocks(String rid) {
        DocumentSnapshot doc = FirestoreFutures.await(firestore.collection(RECRUITMENTS).document(rid).get());
        if (!doc.exists()) {
            return Optional.empty();
        }
        return Optional.of(locks(doc));
    }

    static Map<Stage, StageLock> locks(DocumentSnapshot doc) {
        Map<Stage, StageLock> locks = new EnumMap<>(Stage.class);
        for (Stage stage : Stage.values()) {
            String path = "stages." + stage;
            locks.put(stage, Boolean.TRUE.equals(doc.getBoolean(path + ".confirmed"))
                    ? StageLock.lockedBy(doc.getString(path + ".confirmedByName"),
                            instant(doc.getTimestamp(path + ".confirmedAt")))
                    : StageLock.UNLOCKED);
        }
        return locks;
    }

    /** 같음 조건만 있어 복합 인덱스가 필요 없다. 정렬은 service가 메모리에서 한다. */
    @Override
    public List<ApplicantSummary> findActive(String rid) {
        return FirestoreFutures.await(firestore.collection(APPLICATIONS)
                        .whereEqualTo("rid", rid)
                        .whereEqualTo("deleted", false)
                        .select(SUMMARY_FIELDS)
                        .get())
                .getDocuments().stream()
                .flatMap(FirestoreApplicantRepository::toSummaryOrSkip)
                .toList();
    }

    @Override
    public Optional<ApplicationRecord> find(String aid) {
        DocumentReference ref = firestore.collection(APPLICATIONS).document(aid);
        DocumentSnapshot doc = FirestoreFutures.await(ref.get());
        if (!doc.exists() || Boolean.TRUE.equals(doc.getBoolean("deleted"))) {
            return Optional.empty();
        }
        ApiFuture<QuerySnapshot> reviews = ref.collection("reviews")
                .orderBy("updatedAt", Query.Direction.DESCENDING).get();
        ApiFuture<QuerySnapshot> history = ref.collection("history")
                .orderBy("at", Query.Direction.DESCENDING).get();
        return Optional.of(new ApplicationRecord(
                doc.getId(),
                require(doc, "rid", doc.getString("rid")),
                require(doc, "formVersion", doc.getLong("formVersion")).intValue(),
                new ApplicationRecord.Applicant(
                        doc.getString("applicant.name"),
                        doc.getString("applicant.studentId"),
                        doc.getString("applicant.major"),
                        doc.getString("applicant.email"),
                        doc.getString("applicant.phone")),
                doc.getString("track"),
                instant(require(doc, "submittedAt", doc.getTimestamp("submittedAt"))),
                answers(doc),
                scoring(doc),
                stages(doc),
                interview(doc),
                registered(doc),
                FirestoreFutures.await(reviews).getDocuments().stream()
                        .map(review -> new ApplicationRecord.Review(
                                review.getId(),
                                review.getString("reviewerName"),
                                review.getString("memo"),
                                integer(review.getLong("manualScore")),
                                instant(review.getTimestamp("updatedAt"))))
                        .toList(),
                FirestoreFutures.await(history).getDocuments().stream()
                        .map(entry -> new ApplicationRecord.History(
                                entry.getString("action"),
                                entry.getString("before"),
                                // 확정 해제 · 삭제처럼 바뀐 값 대신 사유가 있는 이력은 사유를 보여준다.
                                entry.getString("after") == null ? entry.getString("reason") : entry.getString("after"),
                                entry.getString("actorName"),
                                instant(entry.getTimestamp("at"))))
                        .toList()));
    }

    /** 깨진 지원서 하나 때문에 회차 목록 전체가 실패하지 않게 그 문서만 뺀다. 값이 섞일 수 있는 예외 메시지는 남기지 않는다. */
    private static Stream<ApplicantSummary> toSummaryOrSkip(DocumentSnapshot doc) {
        try {
            return Stream.of(toSummary(doc));
        } catch (RuntimeException e) {
            log.error("저장 구조가 깨진 지원서를 목록에서 뺌: {}, error={}", doc.getReference().getPath(),
                    e.getClass().getSimpleName());
            return Stream.empty();
        }
    }

    static ApplicantSummary toSummary(DocumentSnapshot doc) {
        String scoringStatus = require(doc, "scoring.status", doc.getString("scoring.status"));
        return new ApplicantSummary(
                doc.getId(),
                doc.getString("applicant.name"),
                doc.getString("applicant.studentId"),
                doc.getString("applicant.major"),
                doc.getString("applicant.email"),
                doc.getString("track"),
                instant(require(doc, "submittedAt", doc.getTimestamp("submittedAt"))),
                scoringStatus,
                "DONE".equals(scoringStatus) ? doc.getDouble("scoring.totalScore") : null,
                stages(doc),
                instant(doc.getTimestamp("stages.INTERVIEW.interview.startAt")),
                registered(doc));
    }

    static Map<Stage, StageState> stages(DocumentSnapshot doc) {
        Map<Stage, StageState> stages = new EnumMap<>(Stage.class);
        for (Stage stage : Stage.values()) {
            String path = "stages." + stage;
            stages.put(stage, new StageState(
                    StageResult.valueOf(require(doc, path + ".result", doc.getString(path + ".result"))),
                    Boolean.TRUE.equals(doc.getBoolean(path + ".resultFixed")),
                    require(doc, path + ".mailStatus", doc.getString(path + ".mailStatus"))));
        }
        return stages;
    }

    private static boolean registered(DocumentSnapshot doc) {
        String status = doc.getString("member.status");
        return status != null && REGISTERED.contains(status);
    }

    private static ApplicationRecord.Interview interview(DocumentSnapshot doc) {
        String path = "stages.INTERVIEW.interview";
        if (doc.get(path) == null) {
            return null;
        }
        return new ApplicationRecord.Interview(
                instant(doc.getTimestamp(path + ".startAt")),
                integer(doc.getLong(path + ".durationMin")),
                doc.getString(path + ".location"),
                strings(doc.get(path + ".interviewerIds")));
    }

    private static List<SubmittedAnswer> answers(DocumentSnapshot doc) {
        List<SubmittedAnswer> answers = new ArrayList<>();
        for (Map<?, ?> answer : maps(doc, "answers")) {
            answers.add(new SubmittedAnswer(
                    require(doc, "answers.questionId", string(answer.get("questionId"))),
                    string(answer.get("value")),
                    answer.get("values") == null ? null : strings(answer.get("values"))));
        }
        return answers;
    }

    private static ApplicationRecord.Scoring scoring(DocumentSnapshot doc) {
        List<ApplicationRecord.ScoreItem> items = new ArrayList<>();
        for (Map<?, ?> item : maps(doc, "scoring.items")) {
            items.add(new ApplicationRecord.ScoreItem(
                    string(item.get("itemId")),
                    string(item.get("name")),
                    number(doc, "scoring.items.level", item.get("level")).intValue(),
                    number(doc, "scoring.items.weight", item.get("weight")).intValue(),
                    number(doc, "scoring.items.score", item.get("score")).doubleValue(),
                    string(item.get("reason"))));
        }
        return new ApplicationRecord.Scoring(
                require(doc, "scoring.status", doc.getString("scoring.status")),
                integer(doc.getLong("scoring.criteriaVersion")),
                doc.getDouble("scoring.totalScore"),
                items,
                doc.getString("scoring.model"),
                instant(doc.getTimestamp("scoring.scoredAt")),
                doc.getString("scoring.error"),
                Boolean.TRUE.equals(doc.getBoolean("scoring.instructionIgnored")));
    }

    private static List<Map<?, ?>> maps(DocumentSnapshot doc, String field) {
        List<Map<?, ?>> maps = new ArrayList<>();
        if (doc.get(field) instanceof List<?> list) {
            for (Object element : list) {
                maps.add(require(doc, field, element instanceof Map<?, ?> map ? map : null));
            }
        }
        return maps;
    }

    private static Number number(DocumentSnapshot doc, String field, Object value) {
        return require(doc, field, value instanceof Number number ? number : null);
    }

    private static <T> T require(DocumentSnapshot doc, String field, T value) {
        if (value == null) {
            throw new IllegalStateException(doc.getReference().getPath() + " 의 필드 " + field + " 가 올바르지 않습니다.");
        }
        return value;
    }

    private static String string(Object value) {
        return value instanceof String s ? s : null;
    }

    private static List<String> strings(Object value) {
        return value instanceof List<?> list ? list.stream().map(String::valueOf).toList() : List.of();
    }

    private static Integer integer(Long value) {
        return value == null ? null : value.intValue();
    }

    private static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
    }
}
