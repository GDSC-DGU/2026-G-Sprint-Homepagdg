package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaDocumentReader;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Repository;

/** recruitments/{rid}/formVersions의 운영진 읽기 · 쓰기. 필드는 backend/docs/rct-data-model.md 3-1 · 3-2와 같다. */
@Repository
class FirestoreFormAdminRepository implements FormAdminRepository {

    private static final String DRAFT = "DRAFT";
    private static final String PUBLISHED = "PUBLISHED";
    private static final String CRITERIA_VERSIONS = "criteriaVersions";

    private final Firestore firestore;

    FirestoreFormAdminRepository(Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public FormAdminResponse find(String rid, Integer version) {
        DocumentSnapshot recruitment = requireRecruitment(FirestoreFutures.await(recruitmentRef(rid).get()));
        Integer target = version == null ? integer(recruitment, "latestFormVersion") : version;
        if (target == null) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "지원폼이 없습니다.");
        }
        DocumentSnapshot form = FirestoreFutures.await(formRef(rid, target).get());
        if (!form.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "지원폼이 없습니다.");
        }
        Timestamp updatedAt = form.getTimestamp("updatedAt");
        return new FormAdminResponse(
                target,
                form.getString("status"),
                integer(recruitment, "publishedFormVersion"),
                FirestoreFormVersionRepository.toForm(form, target).questions(),
                form.getString("updatedByName"),
                updatedAt == null ? null : KstTime.format(updatedAt.toDate().toInstant()));
    }

    @Override
    public int saveDraft(String rid, List<FormQuestion> questions, AuthenticatedMember member, Instant now) {
        return FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentReference recruitmentRef = recruitmentRef(rid);
            DocumentSnapshot recruitment = requireRecruitment(tx.get(recruitmentRef).get());
            FormDraftValidator.checkTracks(questions,
                    FirestoreRecruitmentRepository.toRecruitment(recruitment).tracks());

            Integer latest = integer(recruitment, "latestFormVersion");
            int version = 1;
            if (latest != null) {
                DocumentSnapshot form = tx.get(formRef(rid, latest)).get();
                if (!form.exists()) {
                    throw new IllegalStateException("recruitments/" + rid + " 의 최신 폼 버전 " + latest + " 문서가 없습니다.");
                }
                // 지원자가 본 게시본은 절대 고치지 않는다. status와 회차의 게시 버전을 둘 다 본다.
                boolean overwritable = DRAFT.equals(form.getString("status"))
                        && !latest.equals(integer(recruitment, "publishedFormVersion"));
                version = overwritable ? latest : latest + 1;
            }

            Timestamp at = timestamp(now);
            Map<String, Object> doc = new HashMap<>();
            doc.put("version", version);
            doc.put("status", DRAFT);
            doc.put("questions", questions.stream().map(FirestoreFormAdminRepository::toMap).toList());
            doc.put("updatedAt", at);
            doc.put("updatedBy", member.userId());
            doc.put("updatedByName", member.name());
            tx.set(formRef(rid, version), doc);
            tx.update(recruitmentRef, Map.of(
                    "latestFormVersion", version, "updatedAt", at, "updatedBy", member.userId()));
            return version;
        });
    }

    @Override
    public void publish(String rid, int version, String actorId, Instant now) {
        FirestoreFutures.runTransaction(firestore, tx -> {
            DocumentReference recruitmentRef = recruitmentRef(rid);
            DocumentReference formRef = formRef(rid, version);
            DocumentSnapshot recruitment = requireRecruitment(tx.get(recruitmentRef).get());
            DocumentSnapshot form = tx.get(formRef).get();
            if (!form.exists()) {
                throw new ApiException(CommonErrorCode.NOT_FOUND, "지원폼 버전을 찾을 수 없습니다.");
            }
            if (Integer.valueOf(version).equals(integer(recruitment, "publishedFormVersion"))) {
                return null;
            }
            Integer criteriaVersion = integer(recruitment, "currentCriteriaVersion");
            if (criteriaVersion == null || criteriaVersion < 1) {
                throw new ApiException(RecruitErrorCode.CRITERIA_NOT_READY);
            }
            DocumentSnapshot criteria = tx.get(recruitmentRef.collection(CRITERIA_VERSIONS)
                    .document(String.valueOf(criteriaVersion))).get();
            // 기준이 쓰는 문항이 폼에 없으면 이 폼으로 낸 지원서의 AI 채점(RCT-028)이 모두 실패한다.
            Set<String> formQuestionIds = FirestoreFormVersionRepository.toForm(form, version).questions().stream()
                    .map(FormQuestion::questionId).collect(Collectors.toSet());
            for (CriteriaItem item : readCriteria(rid, criteriaVersion, criteria)) {
                if (!formQuestionIds.containsAll(item.questionIds())) {
                    throw new ApiException(RecruitErrorCode.CRITERIA_QUESTION_MISMATCH);
                }
            }

            Timestamp at = timestamp(now);
            tx.update(formRef, Map.of("status", PUBLISHED, "publishedAt", at, "publishedBy", actorId));
            tx.update(recruitmentRef, Map.of(
                    "publishedFormVersion", version, "updatedAt", at, "updatedBy", actorId));
            return null;
        });
    }

    private static List<CriteriaItem> readCriteria(String rid, int version, DocumentSnapshot criteria) {
        try {
            return CriteriaDocumentReader.readItems(criteria);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(
                    "recruitments/" + rid + " 의 현재 기준 버전 " + version + " 문서가 없거나 올바르지 않습니다.");
        }
    }

    private static DocumentSnapshot requireRecruitment(DocumentSnapshot recruitment) {
        if (!recruitment.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차를 찾을 수 없습니다.");
        }
        return recruitment;
    }

    private DocumentReference recruitmentRef(String rid) {
        return firestore.collection(FirestoreRecruitmentRepository.COLLECTION).document(rid);
    }

    private DocumentReference formRef(String rid, int version) {
        return recruitmentRef(rid).collection(FirestoreFormVersionRepository.COLLECTION)
                .document(String.valueOf(version));
    }

    private static Map<String, Object> toMap(FormQuestion question) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("questionId", question.questionId());
        map.put("type", question.type().name());
        map.put("title", question.title());
        map.put("description", question.description());
        map.put("required", question.required());
        map.put("maxLength", question.maxLength());
        map.put("options", question.options());
        map.put("trackOnly", question.trackOnly());
        return map;
    }

    private static Integer integer(DocumentSnapshot doc, String field) {
        Long value = doc.getLong(field);
        return value == null ? null : value.intValue();
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
