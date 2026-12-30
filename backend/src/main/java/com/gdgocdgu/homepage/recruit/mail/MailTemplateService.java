package com.gdgocdgu.homepage.recruit.mail;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.gdgocdgu.homepage.common.mail.MailSender;
import com.gdgocdgu.homepage.common.time.KstTime;
import com.gdgocdgu.homepage.common.validation.IdentityNormalizer;
import com.gdgocdgu.homepage.recruit.RecruitErrorCode;
import com.gdgocdgu.homepage.recruit.Recruitment;
import com.gdgocdgu.homepage.recruit.RecruitmentRepository;
import com.gdgocdgu.homepage.recruit.applicant.ApplicantRepository;
import com.gdgocdgu.homepage.recruit.applicant.ApplicationRecord;
import java.time.Clock;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;

/** 결과 메일 템플릿 조회 · 저장 · 테스트 발송 (API-RCT-022 · 023 · 034). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class MailTemplateService {

    static final int SUBJECT_MAX = 100;
    static final int BODY_MAX = 5000;

    /** 서버가 만드는 지원서 ID 모양. 경로 구분자 같은 문자가 문서 경로에 들어가지 않게 한다. */
    private static final Pattern AID = Pattern.compile("a_[A-Za-z0-9]{1,40}");

    private final MailTemplateRepository templateRepository;
    private final ApplicantRepository applicantRepository;
    private final RecruitmentRepository recruitmentRepository;
    private final MailSender mailSender;
    private final Clock clock;

    public MailTemplateService(MailTemplateRepository templateRepository, ApplicantRepository applicantRepository,
            RecruitmentRepository recruitmentRepository, MailSender mailSender, Clock clock) {
        this.templateRepository = templateRepository;
        this.applicantRepository = applicantRepository;
        this.recruitmentRepository = recruitmentRepository;
        this.mailSender = mailSender;
        this.clock = clock;
    }

    /** API-RCT-022 */
    public MailTemplateListResponse list() {
        return MailTemplateListResponse.of(templateRepository.findAll());
    }

    /** API-RCT-023. 저장할 때마다 새 버전이 되고, 이미 시작한 발송 작업은 그때의 버전을 그대로 쓴다. */
    public MailTemplateSaveResponse save(String rawKey, MailTemplateRequest request, String actorId) {
        MailTemplateKey key = MailTemplateKey.parse(rawKey);
        String subject = required(request.subject(), "메일 제목", SUBJECT_MAX).strip();
        String body = required(request.bodyMarkdown(), "본문", BODY_MAX);
        if (subject.chars().anyMatch(Character::isISOControl)) {
            throw invalid("메일 제목에는 줄바꿈을 넣을 수 없습니다.");
        }
        Set<String> unknown = new LinkedHashSet<>(MailTemplateText.unknownVariables(key, subject));
        unknown.addAll(MailTemplateText.unknownVariables(key, body));
        if (!unknown.isEmpty()) {
            throw new ApiException(RecruitErrorCode.UNKNOWN_VARIABLE,
                    "사용할 수 없는 변수가 있습니다: " + String.join(" ", unknown));
        }
        return new MailTemplateSaveResponse(key,
                templateRepository.save(key, subject, body, actorId, clock.instant()));
    }

    /** API-RCT-034. 받는 사람은 항상 요청한 운영진 본인이고, 지원서와 발송 기록은 바꾸지 않는다. */
    public TestMailResponse sendTest(String rawKey, TestMailRequest request, String actorId) {
        MailTemplateKey key = MailTemplateKey.parse(rawKey);
        MailTemplate template = templateRepository.find(key).orElseThrow(MailTemplateKey::notFound);
        String sampleAid = request == null ? null : request.sampleAid();
        Map<MailVariable, String> values = sampleAid == null ? MailValues.examples() : sampleValues(sampleAid);
        String recipient = templateRepository.findMemberEmail(actorId)
                .map(IdentityNormalizer::email)
                .orElseThrow(() -> new ApiException(RecruitErrorCode.MAIL_SEND_FAILED,
                        "운영진 계정에 등록된 이메일이 올바르지 않습니다."));

        MailResult result = mailSender.send(
                MailTemplateText.render(recipient, template.subject(), template.bodyMarkdown(), values));
        if (result.status() != MailResult.Status.SENT) {
            throw new ApiException("MAIL_AUTH_FAILED".equals(result.errorCode())
                    ? RecruitErrorCode.MAIL_AUTH_FAILED : RecruitErrorCode.MAIL_SEND_FAILED);
        }
        return new TestMailResponse(IdentityNormalizer.maskedEmail(recipient), KstTime.format(clock.instant()));
    }

    private Map<MailVariable, String> sampleValues(String aid) {
        ApplicationRecord application = (AID.matcher(aid).matches()
                ? applicantRepository.find(aid) : Optional.<ApplicationRecord>empty())
                .orElseThrow(() -> new ApiException(CommonErrorCode.NOT_FOUND, "샘플 지원서를 찾을 수 없습니다."));
        Recruitment recruitment = recruitmentRepository.findById(application.rid())
                .orElseThrow(() -> new IllegalStateException("applications/" + aid + " 의 회차 문서가 없습니다."));
        return MailValues.of(application, recruitment.cohort());
    }

    private static String required(String value, String label, int max) {
        if (value == null || value.isBlank()) {
            throw invalid(label + "을 입력해주세요.");
        }
        if (value.length() > max) {
            throw invalid(label + "은 " + max + "자 이내로 입력해주세요.");
        }
        return value;
    }

    private static ApiException invalid(String message) {
        return new ApiException(CommonErrorCode.VALIDATION_FAILED, message);
    }
}
