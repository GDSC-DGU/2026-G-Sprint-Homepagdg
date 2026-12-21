package com.gdgocdgu.homepage.recruit;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import java.time.Clock;
import java.util.List;
import org.springframework.stereotype.Service;

/** 운영진 지원폼 관리 (API-RCT-009 ~ 011). 권한 검사는 컨트롤러의 {@code @AdminOnly}가 한다. */
@Service
public class FormAdminService {

    private final FormAdminRepository formAdminRepository;
    private final Clock clock;

    public FormAdminService(FormAdminRepository formAdminRepository, Clock clock) {
        this.formAdminRepository = formAdminRepository;
        this.clock = clock;
    }

    /** API-RCT-009. {@code version}이 없으면 가장 최근 버전을 돌려준다. */
    public FormAdminResponse get(String rid, Integer version) {
        return formAdminRepository.find(rid, version);
    }

    /** API-RCT-010. 게시하기 전에는 지원자에게 보이지 않는다. */
    public FormDraftResponse saveDraft(String rid, FormDraftRequest request, AuthenticatedMember member) {
        List<FormQuestion> questions = FormDraftValidator.validate(request);
        return new FormDraftResponse(formAdminRepository.saveDraft(rid, questions, member, clock.instant()), "DRAFT");
    }

    /** API-RCT-011. 모집 중에 새 버전을 게시하면 작성 중이던 지원자는 FORM_CHANGED(RCT-005)를 받는다. */
    public FormPublishResponse publish(String rid, FormPublishRequest request, String actorId) {
        if (request == null || request.version() == null) {
            throw RecruitmentInputs.invalid();
        }
        formAdminRepository.publish(rid, request.version(), actorId, clock.instant());
        return new FormPublishResponse(request.version());
    }
}
