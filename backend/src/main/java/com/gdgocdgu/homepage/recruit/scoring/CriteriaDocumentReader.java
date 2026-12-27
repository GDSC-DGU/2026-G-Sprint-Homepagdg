package com.gdgocdgu.homepage.recruit.scoring;

import com.google.cloud.firestore.DocumentSnapshot;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * {@code recruitments/{rid}/criteriaVersions/{version}} 문서의 {@code items}를 읽는다(rct-data-model.md 3-3).
 * 채점(API-RCT-028)과 기준 조회(API-RCT-012)가 같은 규칙으로 읽도록 한 곳에 둔다. 저장된 순서를 그대로 지킨다.
 */
public final class CriteriaDocumentReader {

    private CriteriaDocumentReader() {
    }

    /** 형식이 맞지 않으면 내용 없이 {@link IllegalArgumentException}을 던진다. */
    public static List<CriteriaItem> readItems(DocumentSnapshot criteria) {
        if (!(criteria.get("items") instanceof List<?> raw) || raw.isEmpty()) {
            throw malformed();
        }
        List<CriteriaItem> items = new ArrayList<>();
        for (Object element : raw) {
            if (!(element instanceof Map<?, ?> map)) {
                throw malformed();
            }
            if (!(map.get("weight") instanceof Number number) || number.doubleValue() != Math.rint(number.doubleValue())
                    || number.longValue() < 0 || number.longValue() > 100) {
                throw malformed();
            }
            items.add(new CriteriaItem(
                    requiredString(map, "itemId"),
                    requiredString(map, "name"),
                    stringList(map.get("questionIds")),
                    requiredString(map, "guide"),
                    number.intValue()));
        }
        return items;
    }

    private static String requiredString(Map<?, ?> map, String key) {
        if (!(map.get(key) instanceof String s) || s.isBlank()) {
            throw malformed();
        }
        return s;
    }

    private static List<String> stringList(Object raw) {
        if (!(raw instanceof List<?> list)) {
            throw malformed();
        }
        List<String> strings = new ArrayList<>();
        for (Object element : list) {
            if (!(element instanceof String s)) {
                throw malformed();
            }
            strings.add(s);
        }
        return strings;
    }

    private static IllegalArgumentException malformed() {
        return new IllegalArgumentException("평가 기준 문서 형식이 올바르지 않습니다.");
    }
}
