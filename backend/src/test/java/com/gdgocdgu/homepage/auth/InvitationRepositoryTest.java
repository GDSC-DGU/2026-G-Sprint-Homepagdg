package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.error.ApiException;
import com.gdgocdgu.homepage.common.mail.MailResult;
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
import org.junit.jupiter.params.provider.ValueSource;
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
    private final DocumentSnapshot invitation = mock(DocumentSnapshot.class);
    private final DocumentReference logRef = mock(DocumentReference.class);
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
        when(firestore.<Object>runTransaction(any())).thenAnswer(invocation -> {
            Transaction.Function<Object> callback = invocation.getArgument(0);
            try {
                return ApiFutures.immediateFuture(callback.updateCallback(transaction));
            } catch (Exception e) {
                return ApiFutures.immediateFailedFuture(e);
            }
        });
    }

    @Test
    void 유효한_초대는_반복_조회해도_링크를_소진하지_않는다() {
        givenActive();
        var expected = new InvitationRepository.InviteeDetails("테스트 회원", "2022123444");
        assertThat(repository.findInvitee(TOKEN_HASH, NOW)).isEqualTo(expected);
        assertThat(repository.findInvitee(TOKEN_HASH, NOW)).isEqualTo(expected);
        verifyNoWrites();
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING_SEND", "USED", "REVOKED", "FAILED"})
    void 활성_상태가_아닌_초대는_회원_정보를_조회하지_않는다(String status) {
        givenActive();
        when(invitation.get("status")).thenReturn(status);
        assertUnavailable();
        verify(transaction, never()).get(memberRef);
    }

    @Test
    void 초대가_없거나_만료_시각과_같으면_사용할_수_없다() {
        givenActive();
        when(invitation.exists()).thenReturn(false);
        assertUnavailable();
        when(invitation.exists()).thenReturn(true);
        when(invitation.get("expiresAt")).thenReturn(timestamp(NOW));
        assertUnavailable();
        verify(transaction, never()).get(memberRef);
    }

    @Test
    void 발송_미확인_또는_사용_기록이_있는_초대는_거부한다() {
        givenActive();
        when(invitation.get("mailStatus")).thenReturn("UNKNOWN");
        assertUnavailable();
        when(invitation.get("mailStatus")).thenReturn("SENT");
        when(invitation.get("usedAt")).thenReturn(timestamp(NOW));
        assertUnavailable();
    }

    @Test
    void 회원의_활성_키가_다르거나_이미_연결된_경우_초대를_거부한다() {
        givenActive();
        when(member.get("activeInvitationKey")).thenReturn("new-key");
        assertUnavailable();
        when(member.get("activeInvitationKey")).thenReturn(TOKEN_HASH);
        when(member.get("googleSub")).thenReturn("test-sub");
        assertUnavailable();
    }

    @Test
    void 삭제_중이거나_없는_회원의_초대는_거부한다() {
        givenActive();
        when(member.get("privacyState")).thenReturn("DELETING");
        assertUnavailable();
        when(member.get("privacyState")).thenReturn("PRESENT");
        when(member.exists()).thenReturn(false);
        assertUnavailable();
    }

    @Test
    void 유효한_초대라도_비활성_회원이면_사용자_비활성_오류를_반환한다() {
        givenActive();
        when(member.get("isActive")).thenReturn(false);
        assertThatThrownBy(() -> repository.findInvitee(TOKEN_HASH, NOW))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.USER_INACTIVE);
        verifyNoWrites();
    }

    private void givenActive() {
        when(transaction.get(invitationRef)).thenReturn(ApiFutures.immediateFuture(invitation));
        when(invitation.exists()).thenReturn(true);
        when(invitation.get("userId")).thenReturn(USER_ID);
        when(invitation.get("status")).thenReturn("ACTIVE");
        when(invitation.get("mailStatus")).thenReturn("SENT");
        when(invitation.get("expiresAt")).thenReturn(timestamp(NOW.plusSeconds(1)));
        when(member.get("activeInvitationKey")).thenReturn(TOKEN_HASH);
        when(member.getString("name")).thenReturn("테스트 회원");
        when(member.getString("studentId")).thenReturn("2022123444");
    }

    private void assertUnavailable() {
        assertThatThrownBy(() -> repository.findInvitee(TOKEN_HASH, NOW))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.INVITATION_UNAVAILABLE);
        verifyNoWrites();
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
                .hasSize(11)
                .containsEntry("userId", USER_ID)
                .containsEntry("status", "PENDING_SEND")
                .containsEntry("mailStatus", "PENDING")
                .containsEntry("mailErrorCode", null)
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

    @Test
    @SuppressWarnings("unchecked")
    void 발송_확인_후_초대를_활성화하고_72시간_유효기간과_이력을_기록한다() {
        givenPending();
        assertThat(complete(MailResult.sent())).isTrue();

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue())
                .containsEntry("status", "ACTIVE")
                .containsEntry("mailStatus", "SENT")
                .containsEntry("mailErrorCode", null)
                .containsEntry("sentAt", timestamp(NOW))
                .containsEntry("expiresAt", timestamp(NOW.plusSeconds(259200)))
                .containsEntry("deleteAfter", timestamp(NOW.plusSeconds(259200)));
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue())
                .containsEntry("activeInvitationKey", TOKEN_HASH)
                .containsEntry("pendingInvitationKey", null)
                .containsEntry("invitationLeaseUntil", null);
        verify(transaction).create(logRef, Map.of(
                "type", "INVITATION_SENT", "createdAt", timestamp(NOW),
                "actor", Map.of("type", "ADMIN", "userId", "usr_admin"),
                "target", Map.of("userId", USER_ID), "content", "초대 링크를 발송함"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void 발송_실패를_저장하고_예약을_해제한다() {
        givenPending();
        assertThat(complete(MailResult.failed("MAIL_AUTH_FAILED"))).isFalse();

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue())
                .containsEntry("status", "FAILED")
                .containsEntry("mailStatus", "FAILED")
                .containsEntry("mailErrorCode", "MAIL_AUTH_FAILED")
                .containsEntry("deleteAfter", timestamp(NOW));
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("pendingInvitationKey", null)
                .doesNotContainKey("activeInvitationKey");
        verify(transaction, never()).create(eq(logRef), anyMap());
    }

    @Test
    @SuppressWarnings("unchecked")
    void 발송_여부가_불명확하면_예약과_기록을_보존하고_활성화하지_않는다() {
        givenPending();
        assertThat(complete(MailResult.unknown())).isFalse();

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue())
                .containsEntry("status", "PENDING_SEND")
                .containsEntry("mailStatus", "UNKNOWN")
                .containsEntry("mailErrorCode", "MAIL_SEND_UNCONFIRMED")
                .containsEntry("deleteAfter", null);
        verify(transaction, never()).update(eq(memberRef), anyMap());
        verify(transaction, never()).create(eq(logRef), anyMap());
    }

    @Test
    @SuppressWarnings("unchecked")
    void 만료된_발송_예약은_성공해도_활성화하지_않는다() {
        givenPending();
        when(member.get("invitationLeaseUntil")).thenReturn(timestamp(NOW));
        assertThat(complete(MailResult.sent())).isFalse();

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("status", "REVOKED")
                .containsEntry("mailStatus", "SENT").containsEntry("revokedAt", timestamp(NOW));
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).doesNotContainKey("activeInvitationKey");
    }

    @Test
    @SuppressWarnings("unchecked")
    void 다른_예약이_생겼으면_기존_발송_결과로_덮어쓰지_않는다() {
        givenPending();
        when(member.get("pendingInvitationKey")).thenReturn("other-key");
        assertThat(complete(MailResult.sent())).isFalse();

        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("status", "REVOKED");
        verify(transaction, never()).update(eq(memberRef), anyMap());
    }

    @Test
    void 수신_주소가_변경되면_발송된_링크를_활성화하지_않는다() {
        givenPending();
        when(member.get("email")).thenReturn("new@example.com");
        assertThat(complete(MailResult.sent())).isFalse();
    }

    @Test
    void 이미_활성화된_초대의_저장을_재시도해도_변경_이력을_중복_생성하지_않는다() {
        givenPending();
        when(invitation.get("status")).thenReturn("ACTIVE");
        when(invitation.get("mailStatus")).thenReturn("SENT");
        when(invitation.get("expiresAt")).thenReturn(timestamp(NOW.plusSeconds(3600)));
        when(member.get("activeInvitationKey")).thenReturn(TOKEN_HASH);
        assertThat(complete(MailResult.sent())).isTrue();
        verifyNoWrites();
    }

    private void givenPending() {
        CollectionReference logs = mock(CollectionReference.class);
        when(firestore.collection("userChangeLogs")).thenReturn(logs);
        when(logs.document(startsWith("log_"))).thenReturn(logRef);
        when(transaction.get(invitationRef)).thenReturn(ApiFutures.immediateFuture(invitation));
        when(invitation.exists()).thenReturn(true);
        when(invitation.get("userId")).thenReturn(USER_ID);
        when(invitation.get("status")).thenReturn("PENDING_SEND");
        when(invitation.get("mailStatus")).thenReturn("PENDING");
        when(member.get("pendingInvitationKey")).thenReturn(TOKEN_HASH);
        when(member.get("invitationLeaseUntil")).thenReturn(timestamp(NOW.plusSeconds(300)));
    }

    private boolean complete(MailResult result) {
        return repository.completeInitial(USER_ID, TOKEN_HASH, "member@example.com", "usr_admin", result, NOW);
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
