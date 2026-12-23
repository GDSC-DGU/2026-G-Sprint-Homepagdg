package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.Map;
import java.util.function.Consumer;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.ArgumentCaptor;

class InvitationRepositoryTest {

    private static final String USER_ID = "usr_test";
    private static final String TOKEN_HASH = "test-token-hash";
    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");

    private final Firestore firestore = mock(Firestore.class);
    private final Transaction transaction = mock(Transaction.class);
    private final DocumentReference memberRef = mock(DocumentReference.class);
    private final DocumentReference invitationRef = mock(DocumentReference.class);
    private final DocumentSnapshot member = mock(DocumentSnapshot.class);
    private final InvitationRepository repository = new InvitationRepository(firestore, "users", "googleSub", "isActive");

    @BeforeEach
    void setUp() {
        CollectionReference users = mock(CollectionReference.class);
        CollectionReference invitations = mock(CollectionReference.class);
        when(firestore.collection("users")).thenReturn(users);
        when(firestore.collection("authInvitations")).thenReturn(invitations);
        when(users.document(USER_ID)).thenReturn(memberRef);
        when(invitations.document(TOKEN_HASH)).thenReturn(invitationRef);
        when(transaction.get(memberRef)).thenReturn(ApiFutures.immediateFuture(member));
        when(member.exists()).thenReturn(true);
        when(member.get("isActive")).thenReturn(true);
        when(member.get("email")).thenReturn(" Member@Example.COM ");
        when(firestore.<String>runTransaction(any())).thenAnswer(invocation -> {
            Transaction.Function<String> callback = invocation.getArgument(0);
            try {
                return ApiFutures.immediateFuture(callback.updateCallback(transaction));
            } catch (Exception e) {
                return ApiFutures.immediateFailedFuture(e);
            }
        });
    }

    @Test
    @SuppressWarnings("unchecked")
    void 발송_대기_초대와_회원의_예약_정보를_한_트랜잭션에서_저장한다() {
        assertThat(reserve()).isEqualTo("member@example.com");

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        var order = inOrder(transaction);
        order.verify(transaction).get(memberRef);
        order.verify(transaction).create(eq(invitationRef), fields.capture());
        order.verify(transaction).update(memberRef, Map.of(
                "pendingInvitationKey", TOKEN_HASH,
                "invitationLeaseUntil", timestamp(NOW.plusSeconds(300)),
                "invitationRetryAt", timestamp(NOW.plusSeconds(60)),
                "updatedAt", timestamp(NOW)));

        assertThat(fields.getValue())
                .hasSize(10)
                .containsEntry("userId", USER_ID)
                .containsEntry("status", "PENDING_SEND")
                .containsEntry("mailStatus", "PENDING")
                .containsEntry("mailStatusUpdatedAt", timestamp(NOW))
                .containsEntry("createdAt", timestamp(NOW))
                .containsEntry("sentAt", null)
                .containsEntry("expiresAt", null)
                .containsEntry("usedAt", null)
                .containsEntry("revokedAt", null)
                .containsEntry("deleteAfter", timestamp(NOW.plusSeconds(300)));
    }

    @ParameterizedTest
    @MethodSource("invalidMembers")
    void 회원이_초대_가능한_상태가_아니면_저장하지_않는다(
            Consumer<DocumentSnapshot> change, AuthErrorCode code) {
        change.accept(member);

        assertThatThrownBy(this::reserve).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(code);
        verifyNoWrites();
    }

    static Stream<Arguments> invalidMembers() {
        return Stream.of(
                Arguments.of((Consumer<DocumentSnapshot>) m -> when(m.exists()).thenReturn(false), AuthErrorCode.USER_NOT_FOUND),
                Arguments.of((Consumer<DocumentSnapshot>) m -> when(m.get("isActive")).thenReturn(false), AuthErrorCode.USER_INACTIVE),
                Arguments.of((Consumer<DocumentSnapshot>) m -> when(m.get("googleSub")).thenReturn("test-sub"), AuthErrorCode.USER_ALREADY_LINKED));
    }

    @Test
    void 기존_발송_예약이_있으면_최초_초대를_다시_생성하지_않는다() {
        when(member.get("pendingInvitationKey")).thenReturn("existing-pending-key");

        assertThatThrownBy(this::reserve).isInstanceOf(IllegalStateException.class);
        verifyNoWrites();
    }

    @Test
    void 활성_초대가_있으면_기존_링크를_유지한다() {
        when(member.get("activeInvitationKey")).thenReturn("existing-active-key");

        assertThatThrownBy(this::reserve).isInstanceOf(IllegalStateException.class);
        verifyNoWrites();
    }

    @Test
    void 수신_주소가_유효하지_않으면_발송을_예약하지_않는다() {
        when(member.get("email")).thenReturn("invalid-email");

        assertThatThrownBy(this::reserve).isInstanceOf(IllegalStateException.class);
        verifyNoWrites();
    }

    private String reserve() {
        return repository.reserveInitial(USER_ID, TOKEN_HASH, NOW, NOW.plusSeconds(300), NOW.plusSeconds(60));
    }

    private void verifyNoWrites() {
        verify(transaction, never()).create(any(DocumentReference.class), anyMap());
        verify(transaction, never()).update(any(DocumentReference.class), anyMap());
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
