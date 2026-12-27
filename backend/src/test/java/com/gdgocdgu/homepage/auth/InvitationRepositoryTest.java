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
import com.gdgocdgu.homepage.auth.InvitationService.SendType;
import com.gdgocdgu.homepage.common.mail.MailResult;
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Transaction;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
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
    private final DocumentReference previousRef = mock(DocumentReference.class);
    private final DocumentSnapshot previous = mock(DocumentSnapshot.class);
    private final DocumentSnapshot member = mock(DocumentSnapshot.class);
    private final DocumentSnapshot invitation = mock(DocumentSnapshot.class);
    private final DocumentReference logRef = mock(DocumentReference.class);
    private final UserIdentityRepository identities = mock(UserIdentityRepository.class);
    private final LoginMemberRepository loginMembers = new LoginMemberRepository(firestore, "users", "googleSub", "isActive");
    private final InvitationRepository repository = new InvitationRepository(firestore, identities, loginMembers,
            Clock.fixed(NOW, ZoneOffset.UTC), "users", "googleSub", "isActive");
    private final GoogleTokenVerifier.GoogleAccount account =
            new GoogleTokenVerifier.GoogleAccount("test-sub", "google@example.com");

    @BeforeEach
    void setUp() {
        CollectionReference users = mock(CollectionReference.class);
        CollectionReference invitations = mock(CollectionReference.class);
        when(firestore.collection("users")).thenReturn(users);
        when(firestore.collection("authInvitations")).thenReturn(invitations);
        when(users.document(USER_ID)).thenReturn(memberRef);
        when(invitations.document(TOKEN_HASH)).thenReturn(invitationRef);
        when(invitations.document("previous-key")).thenReturn(previousRef);
        when(transaction.get(previousRef)).thenReturn(ApiFutures.immediateFuture(previous));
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
    void 연결_해제는_회원_인증_버전과_이전_초대_및_Google_키를_한번에_정리한다() throws Exception {
        givenLinked();
        DocumentReference key = mock(DocumentReference.class);
        when(identities.findOwnedGoogleKey(transaction, "test-sub", USER_ID)).thenReturn(Optional.of(key));
        when(member.get("authVersion")).thenReturn(7L);
        when(member.getString("activeInvitationKey")).thenReturn("previous-key");
        when(previous.exists()).thenReturn(true);
        when(previous.get("userId")).thenReturn(USER_ID);
        when(previous.get("status")).thenReturn("ACTIVE");
        when(member.getString("pendingInvitationKey")).thenReturn(TOKEN_HASH);
        when(invitation.get("status")).thenReturn("PENDING_SEND");

        assertThat(repository.unlinkGoogle(USER_ID, "usr_admin")).isTrue();
        var order = inOrder(transaction);
        order.verify(transaction).get(memberRef);
        order.verify(transaction).get(previousRef);
        order.verify(transaction).get(invitationRef);
        order.verify(transaction).delete(key);
        Map<String, Object> revoked = Map.of("status", "REVOKED", "revokedAt", timestamp(NOW), "deleteAfter", timestamp(NOW));
        verify(transaction).update(previousRef, revoked);
        verify(transaction).update(invitationRef, revoked);
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("googleSub", null).containsEntry("googleEmail", null)
                .containsEntry("authVersion", 8L).containsEntry("activeInvitationKey", null)
                .containsEntry("pendingInvitationKey", null).containsEntry("invitationLeaseUntil", null)
                .containsEntry("invitationRetryAt", null).doesNotContainKeys("email", "role", "isActive");
        verify(transaction).create(logRef, Map.of(
                "type", "GOOGLE_ACCOUNT_UNLINKED", "createdAt", timestamp(NOW),
                "actor", Map.of("type", "ADMIN", "userId", "usr_admin"),
                "target", Map.of("userId", USER_ID), "content", "Google 계정 연결을 해제함"));
    }

    @Test
    void 기존_회원의_인증_버전이_없으면_0에서_1로_올린다() {
        givenLinked();
        when(member.get("isActive")).thenReturn(false);
        assertThat(repository.unlinkGoogle(USER_ID, "usr_admin")).isFalse();
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("authVersion", 1L);
        verify(transaction, never()).delete(any(DocumentReference.class));
    }

    @Test
    void 이미_연결이_해제된_회원은_초대와_이력을_변경하지_않는다() {
        givenInvitation();
        when(member.getString("activeInvitationKey")).thenReturn("previous-key");
        assertThatThrownBy(() -> repository.unlinkGoogle(USER_ID, "usr_admin"))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.USER_ALREADY_UNLINKED);
        verifyNoWrites();
        verify(transaction, never()).get(previousRef);
    }

    @Test
    void 없는_회원은_연결_해제할_수_없다() {
        givenInvitation();
        when(member.exists()).thenReturn(false);
        assertThatThrownBy(() -> repository.unlinkGoogle(USER_ID, "usr_admin"))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.USER_NOT_FOUND);
        verifyNoWrites();
    }

    private void givenLinked() {
        givenInvitation();
        when(member.getString("googleSub")).thenReturn("test-sub");
    }

    @Test
    void 계정_연결은_초대_소진과_세션_저장_및_이력_기록을_함께_처리한다() throws Exception {
        givenActive();
        DocumentReference key = mock(DocumentReference.class);
        when(identities.requireGoogleAvailable(transaction, "googleSub", account.subject())).thenReturn(key);
        CollectionReference sessions = mock(CollectionReference.class);
        DocumentReference sessionRef = mock(DocumentReference.class);
        when(firestore.collection("authSessions")).thenReturn(sessions);
        when(sessions.document("session-id")).thenReturn(sessionRef);

        LoginSession session = repository.accept(TOKEN_HASH, account, member ->
                new LoginSession("session-id", member, NOW, NOW.plusSeconds(3600), "access", "refresh", "refresh-hash"));

        assertThat(session.member()).isEqualTo(new LoginMember(USER_ID, "테스트 회원", "GENERAL", true, 3L));
        verify(identities).createGoogleKey(transaction, key, USER_ID, timestamp(NOW));
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("googleSub", "test-sub")
                .containsEntry("googleEmail", "google@example.com")
                .containsEntry("activeInvitationKey", null)
                .containsEntry("pendingInvitationKey", null)
                .containsEntry("invitationLeaseUntil", null)
                .doesNotContainKey("email");
        verify(transaction).update(invitationRef, Map.of("status", "USED", "usedAt", timestamp(NOW),
                "deleteAfter", timestamp(NOW)));
        verify(transaction).create(eq(sessionRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("refreshTokenHash", "refresh-hash")
                .containsEntry("authVersion", 3L).doesNotContainKeys("refreshToken", "accessToken");
        verify(transaction).create(logRef, Map.of("type", "GOOGLE_ACCOUNT_LINKED", "createdAt", timestamp(NOW),
                "actor", Map.of("type", "SELF", "userId", USER_ID),
                "target", Map.of("userId", USER_ID), "content", "Google 계정을 연결함"));
    }

    @Test
    void 확인_후_사용된_링크는_계정_연결_시점에_다시_거부한다() {
        givenActive();
        repository.findInvitee(TOKEN_HASH, NOW);
        when(invitation.get("status")).thenReturn("USED");
        assertThatThrownBy(() -> repository.accept(TOKEN_HASH, account, member -> {
            throw new AssertionError("이미 사용한 초대로 세션을 발급할 수 없습니다.");
        })).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.INVITATION_UNAVAILABLE);
        verifyNoWrites();
    }

    @Test
    void 중복_계정이면_초대가_유지되고_세션을_발급하지_않는다() throws Exception {
        givenActive();
        when(identities.requireGoogleAvailable(transaction, "googleSub", account.subject()))
                .thenThrow(new ApiException(AuthErrorCode.GOOGLE_ACCOUNT_ALREADY_LINKED));
        assertThatThrownBy(() -> repository.accept(TOKEN_HASH, account, member -> {
            throw new AssertionError("중복 계정에 세션을 발급할 수 없습니다.");
        })).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode()).isEqualTo(AuthErrorCode.GOOGLE_ACCOUNT_ALREADY_LINKED);
        verifyNoWrites();
    }

    @Test
    void 세션_발급에_실패하면_계정_연결과_초대_사용을_기록하지_않는다() {
        givenActive();
        assertThatThrownBy(() -> repository.accept(TOKEN_HASH, account, member -> {
            throw new IllegalStateException("발급 실패");
        })).isInstanceOf(IllegalStateException.class);
        verifyNoWrites();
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
        givenInvitation();
        when(member.getId()).thenReturn(USER_ID);
        when(member.getReference()).thenReturn(memberRef);
        when(member.getString("role")).thenReturn("GENERAL");
        when(member.get("authVersion")).thenReturn(3L);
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
    void 재발송_예약은_이전_활성_링크를_유지한다() {
        when(member.get("activeInvitationKey")).thenReturn("previous-key");
        when(member.getTimestamp("invitationRetryAt")).thenReturn(timestamp(NOW));
        assertThat(reserve(SendType.RESEND)).isEqualTo("member@example.com");
        verify(transaction).create(eq(invitationRef), anyMap());
        verify(transaction, never()).update(eq(previousRef), anyMap());
        verify(transaction).update(memberRef, Map.of("pendingInvitationKey", TOKEN_HASH,
                "invitationLeaseUntil", timestamp(NOW.plusSeconds(300)),
                "invitationRetryAt", timestamp(NOW.plusSeconds(60)), "updatedAt", timestamp(NOW)));
    }

    @Test
    void 재발송_간격이_지나지_않았거나_발송_예약이_남아있으면_거부한다() {
        when(member.getTimestamp("invitationRetryAt")).thenReturn(timestamp(NOW.plusSeconds(1)));
        assertTooSoon();
        when(member.getTimestamp("invitationRetryAt")).thenReturn(timestamp(NOW));
        when(member.getString("pendingInvitationKey")).thenReturn("previous-key");
        when(member.getTimestamp("invitationLeaseUntil")).thenReturn(timestamp(NOW.plusSeconds(1)));
        assertTooSoon();
    }

    private void assertTooSoon() {
        assertThatThrownBy(() -> reserve(SendType.RESEND)).isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AuthErrorCode.INVITATION_RESEND_TOO_SOON);
        verifyNoWrites();
    }

    @Test
    void 발송_확인_불가_예약은_5분_경과_후_교체할_수_있다() {
        when(member.getString("pendingInvitationKey")).thenReturn("previous-key");
        when(member.getTimestamp("invitationLeaseUntil")).thenReturn(timestamp(NOW));
        when(previous.exists()).thenReturn(true);
        when(previous.get("userId")).thenReturn(USER_ID);
        when(previous.get("status")).thenReturn("PENDING_SEND");
        when(previous.get("mailStatus")).thenReturn("UNKNOWN");
        reserve(SendType.RESEND);
        verify(transaction).update(previousRef, Map.of("status", "REVOKED",
                "revokedAt", timestamp(NOW), "deleteAfter", timestamp(NOW)));
        verify(transaction).create(eq(invitationRef), anyMap());
    }

    @Test
    void 재발송_성공_시에만_이전_링크를_무효화하고_재발송_이력을_저장한다() {
        givenResend();
        assertThat(completeResend(MailResult.sent())).isTrue();
        verify(transaction).update(previousRef, Map.of("status", "REVOKED",
                "revokedAt", timestamp(NOW), "deleteAfter", timestamp(NOW)));
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("status", "ACTIVE")
                .containsEntry("expiresAt", timestamp(NOW.plusSeconds(259200)));
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("activeInvitationKey", TOKEN_HASH);
        verify(transaction).create(logRef, Map.of(
                "type", "INVITATION_RESENT", "createdAt", timestamp(NOW),
                "actor", Map.of("type", "ADMIN", "userId", "usr_admin"),
                "target", Map.of("userId", USER_ID), "content", "초대 링크를 재발송함"));
    }

    @Test
    void 재발송_실패는_기존_링크와_만료_시각을_유지한다() {
        givenResend();
        assertThat(completeResend(MailResult.failed("MAIL_SEND_FAILED"))).isFalse();
        verify(transaction, never()).update(eq(previousRef), anyMap());
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(memberRef), fields.capture());
        assertThat(fields.getValue()).doesNotContainKey("activeInvitationKey");
        verify(transaction, never()).create(eq(logRef), anyMap());
    }

    @Test
    void 재발송_확인_불가이면_이전_링크와_예약을_유지한다() {
        givenResend();
        assertThat(completeResend(MailResult.unknown())).isFalse();
        verify(transaction, never()).update(eq(previousRef), anyMap());
        verify(transaction, never()).update(eq(memberRef), anyMap());
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("mailStatus", "UNKNOWN").containsEntry("status", "PENDING_SEND");
    }

    @Test
    void 발송_도중_계정을_연결하면_새_링크를_활성화하지_않는다() {
        givenResend();
        when(member.get("googleSub")).thenReturn("linked-sub");
        when(member.get("pendingInvitationKey")).thenReturn(null);
        assertThat(completeResend(MailResult.sent())).isFalse();
        verify(transaction, never()).update(eq(memberRef), anyMap());
        verify(transaction, never()).update(eq(previousRef), anyMap());
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.captor();
        verify(transaction).update(eq(invitationRef), fields.capture());
        assertThat(fields.getValue()).containsEntry("status", "REVOKED");
    }

    private void givenResend() {
        givenPending();
        when(member.get("activeInvitationKey")).thenReturn("previous-key");
        when(member.getString("activeInvitationKey")).thenReturn("previous-key");
        when(previous.exists()).thenReturn(true);
        when(previous.get("userId")).thenReturn(USER_ID);
        when(previous.get("status")).thenReturn("ACTIVE");
    }

    private boolean completeResend(MailResult result) {
        return repository.complete(USER_ID, TOKEN_HASH, "member@example.com", "usr_admin", SendType.RESEND, result, NOW);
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
        givenInvitation();
        when(invitation.get("status")).thenReturn("PENDING_SEND");
        when(invitation.get("mailStatus")).thenReturn("PENDING");
        when(member.get("pendingInvitationKey")).thenReturn(TOKEN_HASH);
        when(member.get("invitationLeaseUntil")).thenReturn(timestamp(NOW.plusSeconds(300)));
    }

    private void givenInvitation() {
        CollectionReference logs = mock(CollectionReference.class);
        when(firestore.collection("userChangeLogs")).thenReturn(logs);
        when(logs.document(startsWith("log_"))).thenReturn(logRef);
        when(transaction.get(invitationRef)).thenReturn(ApiFutures.immediateFuture(invitation));
        when(invitation.exists()).thenReturn(true);
        when(invitation.get("userId")).thenReturn(USER_ID);
    }

    private boolean complete(MailResult result) {
        return repository.complete(USER_ID, TOKEN_HASH, "member@example.com", "usr_admin", SendType.INITIAL, result, NOW);
    }

    private String reserve() {
        return reserve(SendType.INITIAL);
    }

    private String reserve(SendType type) {
        return repository.reserve(USER_ID, TOKEN_HASH, type, NOW, NOW.plusSeconds(300), NOW.plusSeconds(60));
    }

    private void verifyNoWrites() {
        verify(transaction, never()).delete(any(DocumentReference.class));
        verify(transaction, never()).create(any(DocumentReference.class), anyMap());
        verify(transaction, never()).update(any(DocumentReference.class), anyMap());
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
