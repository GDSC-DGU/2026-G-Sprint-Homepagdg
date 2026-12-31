package com.gdgocdgu.homepage.recruit.mail;

/** 템플릿에서 {{key}}로 쓰는 변수(F-RCT-009). 예시 값은 샘플 지원서 없이 보내는 테스트 메일(RCT-034)에 쓴다. */
enum MailVariable {
    NAME("name", "이름", "예시 지원자"),
    MAJOR("major", "학과", "컴퓨터공학전공"),
    EMAIL("email", "이메일", "applicant@example.com"),
    COHORT("cohort", "기수", "5기"),
    APPLIED_AT("appliedAt", "지원일", "2027.02.20 (토)"),
    INTERVIEW_AT("interviewAt", "면접 일시", "2027.03.06 (토) 14:00"),
    INTERVIEW_LOCATION("interviewLocation", "면접 장소", "신공학관 회의실");

    private final String key;
    private final String label;
    private final String example;

    MailVariable(String key, String label, String example) {
        this.key = key;
        this.label = label;
        this.example = example;
    }

    String key() {
        return key;
    }

    String label() {
        return label;
    }

    String example() {
        return example;
    }

    /** 면접 일시 · 장소는 서류 합격 메일에서만 쓴다. */
    boolean usableIn(MailTemplateKey template) {
        return template == MailTemplateKey.DOC_PASS || (this != INTERVIEW_AT && this != INTERVIEW_LOCATION);
    }
}
