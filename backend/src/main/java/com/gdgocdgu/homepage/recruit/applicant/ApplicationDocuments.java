package com.gdgocdgu.homepage.recruit.applicant;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** applications 문서를 쓰는 repository가 함께 쓰는 도우미. 필드는 backend/docs/rct-data-model.md 3-5 · 3-7과 같다. */
public final class ApplicationDocuments {

    private static final DateTimeFormatter INTERVIEW_TIME =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(KstTime.ZONE);

    /** 서버가 만드는 지원서 ID 모양. 경로 구분자 같은 문자가 문서 경로에 들어가지 않게 한다. */
    static final Pattern AID = Pattern.compile("a_[A-Za-z0-9]{1,40}");

    private ApplicationDocuments() {
    }

    static boolean isActive(DocumentSnapshot app) {
        return app.exists() && !Boolean.TRUE.equals(app.getBoolean("deleted"));
    }

    /** @param stage 전형과 상관없는 이력이면 null */
    public static void addHistory(Transaction tx, DocumentReference application, String action, Stage stage,
            String before, String after, String reason, AuthenticatedMember actor, Timestamp at) {
        Map<String, Object> entry = new HashMap<>();
        entry.put("action", action);
        entry.put("stage", stage == null ? null : stage.name());
        entry.put("before", before);
        entry.put("after", after);
        entry.put("reason", reason);
        entry.put("actorUserId", actor.userId());
        entry.put("actorName", actor.name());
        entry.put("at", at);
        tx.create(application.collection("history").document(), entry);
    }

    /** 이력에 보여줄 면접 일정. 예: 2027-03-10 14:00 · 30분 · 신공학관 3층. 일정이 없으면 null */
    static String interviewText(DocumentSnapshot app) {
        String path = "stages.INTERVIEW.interview";
        Timestamp startAt = app.getTimestamp(path + ".startAt");
        Long durationMin = app.getLong(path + ".durationMin");
        return startAt == null || durationMin == null ? null
                : interviewText(Instant.ofEpochSecond(startAt.getSeconds(), startAt.getNanos()),
                        durationMin.intValue(), app.getString(path + ".location"));
    }

    static String interviewText(Instant startAt, int durationMin, String location) {
        return INTERVIEW_TIME.format(startAt) + " · " + durationMin + "분"
                + (location == null || location.isBlank() ? "" : " · " + location);
    }

    static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
