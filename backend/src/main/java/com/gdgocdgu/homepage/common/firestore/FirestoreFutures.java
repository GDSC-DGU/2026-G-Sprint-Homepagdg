package com.gdgocdgu.homepage.common.firestore;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.google.api.core.ApiFuture;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.atomic.AtomicReference;

/** Firestore SDK의 비동기 결과(ApiFuture)를 기다려 값을 꺼낸다. repository에서만 쓴다. */
public final class FirestoreFutures {

    private FirestoreFutures() {
    }

    public static <T> T await(ApiFuture<T> future) {
        try {
            return future.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Firestore 요청 대기 중 중단되었습니다.", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Firestore 요청이 실패했습니다.", e.getCause());
        }
    }

    /**
     * 트랜잭션을 실행하고 결과를 기다린다. 충돌하면 Firestore가 함수를 다시 실행하므로 함수 안에서는 외부 호출을 하지 않는다.
     * <b>함수 안에서 우리가 던진</b> {@link ApiException} · {@link IllegalStateException}만 그대로 다시 던진다.
     * Firestore · gRPC 내부에서 생긴 예외(같은 타입이어도)는 원문 메시지를 버리고
     * 예외 종류 이름만 담은 {@link IllegalStateException}으로 바꾼다(문서 내용이 메시지에 섞이지 않게).
     */
    public static <T> T runTransaction(Firestore firestore, Transaction.Function<T> function) {
        AtomicReference<Throwable> thrownByFunction = new AtomicReference<>();
        Transaction.Function<T> tracked = transaction -> {
            try {
                return function.updateCallback(transaction);
            } catch (Exception e) {
                thrownByFunction.set(e);
                throw e;
            }
        };
        try {
            return firestore.runTransaction(tracked).get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Firestore 트랜잭션 대기 중 중단되었습니다.");
        } catch (ExecutionException e) {
            Throwable ours = thrownByFunction.get();
            if (ours instanceof ApiException || ours instanceof IllegalStateException) {
                for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
                    if (cause == ours) {
                        throw (RuntimeException) ours;
                    }
                }
            }
            throw new IllegalStateException("Firestore 트랜잭션에 실패했습니다: "
                    + (e.getCause() == null ? "unknown" : e.getCause().getClass().getSimpleName()));
        }
    }
}
