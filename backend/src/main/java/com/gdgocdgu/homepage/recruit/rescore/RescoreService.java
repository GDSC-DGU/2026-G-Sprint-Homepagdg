package com.gdgocdgu.homepage.recruit.rescore;

import com.gdgocdgu.homepage.auth.AuthenticatedMember;
import com.gdgocdgu.homepage.recruit.scoring.ScoringTaskQueue;
import org.springframework.stereotype.Service;

@Service
public class RescoreService {

    private final RescoreRepository repository;
    private final ScoringTaskQueue taskQueue;

    RescoreService(RescoreRepository repository, ScoringTaskQueue taskQueue) {
        this.repository = repository;
        this.taskQueue = taskQueue;
    }

    /**
     * API-RCT-014. 지원서를 현재 기준 버전의 PENDING으로 바꾸고(트랜잭션), 커밋된 뒤에 채점 작업을 큐에 넣는다.
     * {@link ScoringTaskQueue#enqueue}는 예외를 던지지 않는 계약이라 따로 감싸지 않는다. 등록이 안 돼 PENDING에 멈춘
     * 지원서는 RCT-031이 5분 뒤 다시 넣는다.
     */
    public RescoreResponse rescore(String aid, AuthenticatedMember actor) {
        int criteriaVersion = repository.requestRescore(aid, actor);
        taskQueue.enqueue(aid, criteriaVersion);
        return new RescoreResponse(aid, "PENDING", criteriaVersion);
    }
}
