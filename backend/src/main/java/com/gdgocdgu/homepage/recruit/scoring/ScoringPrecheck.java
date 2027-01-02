package com.gdgocdgu.homepage.recruit.scoring;

import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.util.Optional;
import java.util.concurrent.ExecutionException;

/**
 * 채점 전에 확정 실패할 지원서를 가려낸다. 재채점(API-RCT-014)이 기존 점수를 지우기 전에 쓴다.
 * 채점(API-RCT-028)과 같은 코드로 입력을 읽고 AI 요청까지 만들어 보므로 두 판단이 어긋나지 않는다.
 */
public final class ScoringPrecheck {

    /** 지원서의 폼에 평가 기준이 쓰는 문항이 없다. 기준을 바꾼 뒤 예전 폼으로 낸 지원서에서 생긴다. */
    public static final String FORM_QUESTION_NOT_FOUND = "FORM_QUESTION_NOT_FOUND";

    private ScoringPrecheck() {
    }

    /** 트랜잭션 안에서 읽기만 한다. 채점하면 저장될 오류 코드를 돌려주고, 채점할 수 있으면 빈 값. */
    public static Optional<String> findError(Firestore firestore, Transaction tx, DocumentSnapshot app,
            int criteriaVersion) throws InterruptedException, ExecutionException {
        try {
            GradingRequestBuilder.build(app.getId(),
                    FirestoreScoringRepository.readInput(firestore, tx, app, criteriaVersion));
            return Optional.empty();
        } catch (InvalidScoringInputException e) {
            return Optional.of(e.errorCode());
        }
    }
}
