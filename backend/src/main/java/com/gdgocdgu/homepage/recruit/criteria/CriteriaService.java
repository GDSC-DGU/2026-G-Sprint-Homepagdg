package com.gdgocdgu.homepage.recruit.criteria;

import com.gdgocdgu.homepage.recruit.scoring.CriteriaItem;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class CriteriaService {

    private static final Logger log = LoggerFactory.getLogger(CriteriaService.class);

    private final CriteriaRepository criteriaRepository;

    CriteriaService(CriteriaRepository criteriaRepository) {
        this.criteriaRepository = criteriaRepository;
    }

    /** API-RCT-012. 회차의 현재 평가 기준을 돌려준다. */
    public CriteriaResponse get(String rid) {
        return criteriaRepository.findCurrent(rid);
    }

    /**
     * API-RCT-013. 요청을 검사하고 새 기준 버전을 저장한 뒤, 이전 버전으로 채점된 지원서 수를 센다.
     * {@code createdBy}는 저장한 운영진의 userId. 개수는 저장이 끝난 뒤에 집계한다(재채점 자체는 RCT-014).
     * 집계는 덤이라 실패해도 저장은 성공으로 돌려주고 {@code needsRescore}만 null로 둔다(재시도하면 버전이 또 생기므로).
     */
    public CriteriaSaveResponse save(String rid, CriteriaRequest request, String createdBy) {
        List<CriteriaItem> items = CriteriaValidator.validate(request);
        int version = criteriaRepository.saveNewVersion(rid, items, createdBy);
        Integer needsRescore = null;
        try {
            needsRescore = Math.toIntExact(criteriaRepository.countScoredBefore(rid, version));
        } catch (RuntimeException e) {
            log.warn("평가 기준 저장 후 needsRescore 집계 실패: rid={}, version={}", rid, version, e);
        }
        return new CriteriaSaveResponse(version, needsRescore);
    }
}
