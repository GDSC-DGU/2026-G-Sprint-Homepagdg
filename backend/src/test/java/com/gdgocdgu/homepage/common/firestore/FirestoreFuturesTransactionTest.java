package com.gdgocdgu.homepage.common.firestore;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.error.CommonErrorCode;
import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import org.junit.jupiter.api.Test;

/** runTransaction이 어떤 예외를 호출자에게 그대로 주고 어떤 것을 가리는지 확인한다. 에뮬레이터는 쓰지 않는다. */
class FirestoreFuturesTransactionTest {

    private final Firestore firestore = mock(Firestore.class);

    /** 함수를 실제로 실행하고, 실패하면 SDK처럼 한 겹 감싼 실패 future를 돌려준다. */
    @SuppressWarnings("unchecked")
    private void runsFunctionAndWrapsFailure() {
        when(firestore.runTransaction(any(Transaction.Function.class))).thenAnswer(invocation -> {
            Transaction.Function<Object> function = invocation.getArgument(0);
            try {
                return ApiFutures.immediateFuture(function.updateCallback(null));
            } catch (Exception e) {
                return ApiFutures.immediateFailedFuture(new RuntimeException("sdk wrapper", e));
            }
        });
    }

    @SuppressWarnings("unchecked")
    private void failsInsideSdk(Throwable failure) {
        when(firestore.runTransaction(any(Transaction.Function.class)))
                .thenReturn(ApiFutures.immediateFailedFuture(failure));
    }

    @Test
    void 함수가_성공하면_결과를_돌려준다() {
        runsFunctionAndWrapsFailure();

        assertThat(FirestoreFutures.<String>runTransaction(firestore, tx -> "ok")).isEqualTo("ok");
    }

    @Test
    void 함수가_던진_IllegalStateException은_그대로_다시_던진다() {
        runsFunctionAndWrapsFailure();
        IllegalStateException ours = new IllegalStateException("데이터 오류");

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> {
            throw ours;
        })).isSameAs(ours);
    }

    @Test
    void 함수가_던진_ApiException은_그대로_다시_던진다() {
        runsFunctionAndWrapsFailure();
        ApiException ours = new ApiException(CommonErrorCode.NOT_FOUND);

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> {
            throw ours;
        })).isSameAs(ours);
    }

    @Test
    void 함수가_던진_그_밖의_예외는_종류_이름만_담은_IllegalStateException이_된다() {
        runsFunctionAndWrapsFailure();

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> {
            throw new IllegalArgumentException("지원자 홍길동 내용");
        })).isExactlyInstanceOf(IllegalStateException.class)
                .hasMessage("Firestore 트랜잭션에 실패했습니다: RuntimeException")
                .hasMessageNotContaining("홍길동");
    }

    @Test
    void SDK_내부에서_생긴_IllegalStateException은_원문을_가리고_종류만_남긴다() {
        failsInsideSdk(new IllegalStateException("sdk internal secret detail"));

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> "unused"))
                .isExactlyInstanceOf(IllegalStateException.class)
                .hasMessage("Firestore 트랜잭션에 실패했습니다: IllegalStateException")
                .hasMessageNotContaining("secret");
    }

    @Test
    void SDK_내부에서_생긴_원인_사슬_속_IllegalStateException도_가린다() {
        failsInsideSdk(new RuntimeException("outer", new IllegalStateException("grpc secret detail")));

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> "unused"))
                .isExactlyInstanceOf(IllegalStateException.class)
                .hasMessage("Firestore 트랜잭션에 실패했습니다: RuntimeException")
                .hasMessageNotContaining("secret");
    }

    @Test
    void 함수는_ApiException을_던지지_않았는데_SDK가_ApiException을_냈다면_가린다() {
        failsInsideSdk(new ApiException(CommonErrorCode.NOT_FOUND));

        assertThatThrownBy(() -> FirestoreFutures.runTransaction(firestore, tx -> "unused"))
                .isExactlyInstanceOf(IllegalStateException.class)
                .hasMessage("Firestore 트랜잭션에 실패했습니다: ApiException");
    }
}
