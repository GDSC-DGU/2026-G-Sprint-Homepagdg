package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.recruit.applicant.ApplicationRecord;
import java.time.format.DateTimeFormatter;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;

/** 템플릿 변수에 넣을 값. 날짜 모양은 관리자 화면의 미리보기와 같다. */
final class MailValues {

    private static final DateTimeFormatter DAY =
            DateTimeFormatter.ofPattern("yyyy.MM.dd (E)", Locale.KOREAN).withZone(KstTime.ZONE);
    private static final DateTimeFormatter DAY_TIME =
            DateTimeFormatter.ofPattern("yyyy.MM.dd (E) HH:mm", Locale.KOREAN).withZone(KstTime.ZONE);

    private MailValues() {
    }

    static Map<MailVariable, String> examples() {
        Map<MailVariable, String> values = new EnumMap<>(MailVariable.class);
        for (MailVariable variable : MailVariable.values()) {
            values.put(variable, variable.example());
        }
        return values;
    }

    /** 정하지 않은 값(면접 일정 전 등)은 빈 글자로 넣는다. */
    static Map<MailVariable, String> of(ApplicationRecord application, int cohort) {
        ApplicationRecord.Applicant applicant = application.applicant();
        ApplicationRecord.Interview interview = application.interview();
        Map<MailVariable, String> values = new EnumMap<>(MailVariable.class);
        values.put(MailVariable.NAME, orEmpty(applicant.name()));
        values.put(MailVariable.MAJOR, orEmpty(applicant.major()));
        values.put(MailVariable.EMAIL, orEmpty(applicant.email()));
        values.put(MailVariable.COHORT, cohort + "기");
        values.put(MailVariable.APPLIED_AT, DAY.format(application.submittedAt()));
        values.put(MailVariable.INTERVIEW_AT, interview == null || interview.startAt() == null
                ? "" : DAY_TIME.format(interview.startAt()));
        values.put(MailVariable.INTERVIEW_LOCATION, interview == null ? "" : orEmpty(interview.location()));
        return values;
    }

    private static String orEmpty(String value) {
        return value == null ? "" : value;
    }
}
