package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaDocumentReader;
import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/**
 * {@link CriteriaRepository}의 Firestore 구현.
 * 경로와 필드는 backend/docs/rct-data-model.md 3-1 · 3-3과 같다
 * ({@code recruitments/{rid}.currentCriteriaVersion · publishedFormVersion · latestFormVersion}, {@code recruitments/{rid}/criteriaVersions/{version}}).
 */
@Repository
class FirestoreCriteriaRepository implements CriteriaRepository {

    private static final String RECRUITMENTS = "recruitments";
    private static final String CRITERIA_VERSIONS = "criteriaVersions";
    private static final String FORM_VERSIONS = "formVersions";
    private static final String APPLICATIONS = "applications";

    private final Firestore firestore;

    FirestoreCriteriaRepository(@Lazy Firestore firestore) {
        this.firestore = firestore;
    }

    @Override
    public int saveNewVersion(String rid, List<CriteriaItem> items, String createdBy) {
        return FirestoreFutures.runTransaction(firestore, tx -> createVersion(tx, rid, items, createdBy));
    }

    /** 읽기(회차 · 최신 폼)를 모두 끝낸 뒤 쓴다. 충돌하면 Firestore가 다시 실행하므로 외부 호출은 하지 않는다. */
    private int createVersion(Transaction tx, String rid, List<CriteriaItem> items, String createdBy) throws Exception {
        DocumentReference recruitmentRef = firestore.collection(RECRUITMENTS).document(rid);
        DocumentSnapshot recruitment = tx.get(recruitmentRef).get();
        if (!recruitment.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차를 찾을 수 없습니다.");
        }
        // 문항은 게시된 폼 기준으로 검사한다. 게시 전이면 가장 최근(초안) 폼을 쓴다.
        Long publishedFormVersion = recruitment.getLong("publishedFormVersion");
        Long checkedFormVersion = publishedFormVersion != null ? publishedFormVersion
                : recruitment.getLong("latestFormVersion");
        Set<String> formQuestionIds = new HashSet<>();
        if (checkedFormVersion != null) {
            DocumentSnapshot form = tx.get(recruitmentRef.collection(FORM_VERSIONS)
                    .document(String.valueOf(checkedFormVersion))).get();
            if (!form.exists()) {
                throw new IllegalStateException(
                        RECRUITMENTS + "/" + rid + " 의 폼 버전 " + checkedFormVersion + " 문서가 없습니다.");
            }
            formQuestionIds = readQuestionIds(form);
        }
        // 폼이 아직 없으면 formQuestionIds가 비어 있어 모든 문항 참조가 "없는 문항"이 된다.
        for (CriteriaItem item : items) {
            if (!formQuestionIds.containsAll(item.questionIds())) {
                throw CriteriaValidator.invalid();
            }
        }

        Long current = recruitment.getLong("currentCriteriaVersion");
        int version = (current == null ? 0 : current.intValue()) + 1;

        Map<String, Object> doc = new HashMap<>();
        doc.put("version", version);
        doc.put("items", toMaps(items));
        doc.put("createdAt", Timestamp.now());
        doc.put("createdBy", createdBy);
        tx.create(recruitmentRef.collection(CRITERIA_VERSIONS).document(String.valueOf(version)), doc);
        tx.update(recruitmentRef, "currentCriteriaVersion", version, "updatedAt", Timestamp.now());
        return version;
    }

    @Override
    public CriteriaResponse findCurrent(String rid) {
        DocumentReference recruitmentRef = firestore.collection(RECRUITMENTS).document(rid);
        DocumentSnapshot recruitment = FirestoreFutures.await(recruitmentRef.get());
        if (!recruitment.exists()) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "모집 회차를 찾을 수 없습니다.");
        }
        Long current = recruitment.getLong("currentCriteriaVersion");
        if (current == null || current < 1) {
            throw new ApiException(CommonErrorCode.NOT_FOUND, "평가 기준이 없습니다.");
        }
        DocumentSnapshot criteria = FirestoreFutures.await(
                recruitmentRef.collection(CRITERIA_VERSIONS).document(String.valueOf(current)).get());
        if (!criteria.exists()) {
            // currentCriteriaVersion이 가리키는 문서가 없다. 저장 구조가 어긋난 것이라 500으로 둔다(채점은 같은 경우 CRITERIA_NOT_FOUND로 실패 처리).
            throw new IllegalStateException(
                    RECRUITMENTS + "/" + rid + " 의 현재 기준 버전 " + current + " 문서가 없습니다.");
        }
        try {
            return new CriteriaResponse(current.intValue(), CriteriaDocumentReader.readItems(criteria));
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException(criteria.getReference().getPath() + " 의 필드 items 가 올바르지 않습니다.");
        }
    }

    @Override
    public long countScoredBefore(String rid, int version) {
        return FirestoreFutures.await(firestore.collection(APPLICATIONS)
                .whereEqualTo("rid", rid)
                .whereEqualTo("deleted", false)
                .whereLessThan("scoring.criteriaVersion", version)
                .count().get()).getCount();
    }

    private static Set<String> readQuestionIds(DocumentSnapshot form) {
        if (!(form.get("questions") instanceof List<?> questions)) {
            throw new IllegalStateException(form.getReference().getPath() + " 의 필드 questions 가 올바르지 않습니다.");
        }
        Set<String> ids = new HashSet<>();
        for (Object question : questions) {
            if (!(question instanceof Map<?, ?> map) || !(map.get("questionId") instanceof String id)) {
                throw new IllegalStateException(form.getReference().getPath() + " 의 필드 questionId 가 올바르지 않습니다.");
            }
            ids.add(id);
        }
        return ids;
    }

    private static List<Map<String, Object>> toMaps(List<CriteriaItem> items) {
        List<Map<String, Object>> maps = new ArrayList<>();
        for (CriteriaItem item : items) {
            Map<String, Object> map = new LinkedHashMap<>();
            map.put("itemId", item.itemId());
            map.put("name", item.name());
            map.put("questionIds", item.questionIds());
            map.put("guide", item.guide());
            map.put("weight", item.weight());
            maps.add(map);
        }
        return maps;
    }
}
