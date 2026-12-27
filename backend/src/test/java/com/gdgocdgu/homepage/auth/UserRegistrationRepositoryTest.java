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
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import com.google.cloud.firestore.Transaction;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class UserRegistrationRepositoryTest {

    private static final Instant NOW = Instant.parse("2027-01-01T00:00:00Z");
    private static final Timestamp CREATED_AT = Timestamp.ofTimeSecondsAndNanos(NOW.getEpochSecond(), 0);
    private static final String ACTOR_ID = "usr_admin";
    private static final CreateUserRequest GENERAL = new CreateUserRequest(
            "테스트 회원", "2099000001", "member@example.com", "GENERAL", 5);
    private static final CreateUserRequest ADMIN = new CreateUserRequest(
            "테스트 운영진", "2099000001", "member@example.com", "ADMIN", 5);

    private final Firestore firestore = mock(Firestore.class);
    private final Transaction transaction = mock(Transaction.class);
    private final CollectionReference users = mock(CollectionReference.class);
    private final DocumentReference user = mock(DocumentReference.class);
    private final DocumentReference log = mock(DocumentReference.class);
    private final UserIdentityRepository identities = mock(UserIdentityRepository.class);
    private final UserIdentityRepository.RegistrationKeys keys = new UserIdentityRepository.RegistrationKeys(
            mock(DocumentReference.class), mock(DocumentReference.class));
    private final UserRegistrationRepository repository = new UserRegistrationRepository(
            firestore, identities, "users", "googleSub", "isActive");

    @BeforeEach
    void setUp() throws Exception {
        CollectionReference logs = mock(CollectionReference.class);
        when(firestore.collection("users")).thenReturn(users);
        when(users.document(startsWith("usr_"))).thenReturn(user);
        when(firestore.collection("userChangeLogs")).thenReturn(logs);
        when(logs.document(startsWith("log_"))).thenReturn(log);
        when(identities.requireAvailable(transaction, GENERAL.studentId(), GENERAL.email())).thenReturn(keys);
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
    void 일반_회원과_식별_키와_등록_이력을_같은_트랜잭션에서_저장한다() throws Exception {
        String userId = repository.register(GENERAL, ACTOR_ID, NOW);

        assertThat(userId).matches("usr_[0-9a-f]{32}");
        verify(users).document(userId);
        var order = inOrder(identities, transaction);
        ArgumentCaptor<Map<String, Object>> fields = ArgumentCaptor.forClass(Map.class);
        order.verify(identities).requireAvailable(transaction, GENERAL.studentId(), GENERAL.email());
        order.verify(transaction).create(eq(user), fields.capture());
        order.verify(identities).createKeys(transaction, keys, userId, CREATED_AT);
        order.verify(transaction).create(log, Map.of(
                "type", "USER_CREATED", "createdAt", CREATED_AT,
                "actor", Map.of("type", "ADMIN", "userId", ACTOR_ID),
                "target", Map.of("userId", userId), "content", "사용자를 추가함"));
        assertThat(fields.getValue())
                .containsEntry("name", GENERAL.name())
                .containsEntry("studentId", GENERAL.studentId())
                .containsEntry("email", GENERAL.email())
                .containsEntry("role", "GENERAL")
                .containsEntry("cohort", 5)
                .containsEntry("isActive", true)
                .containsEntry("authVersion", 0L)
                .containsEntry("privacyState", "PRESENT")
                .containsEntry("googleSub", null)
                .containsEntry("googleEmail", null)
                .containsEntry("activeInvitationKey", null)
                .containsEntry("pendingInvitationKey", null)
                .containsEntry("invitationLeaseUntil", null)
                .containsEntry("invitationRetryAt", null)
                .containsEntry("deactivatedAt", null)
                .containsEntry("privacyDeleteAfter", null)
                .containsEntry("personalDataDeletedAt", null)
                .containsEntry("createdAt", CREATED_AT)
                .containsEntry("updatedAt", CREATED_AT);
        verify(firestore, never()).collection("authState");
    }

    @Test
    void 운영진을_등록하면_활성_운영진_수가_늘어난다() throws Exception {
        DocumentReference admins = mock(DocumentReference.class);
        DocumentSnapshot state = mock(DocumentSnapshot.class);
        givenAdminState(admins, state);
        when(state.exists()).thenReturn(true);
        when(state.get("activeCount")).thenReturn(2L);

        repository.register(ADMIN, ACTOR_ID, NOW);

        var order = inOrder(identities, transaction);
        order.verify(identities).requireAvailable(transaction, ADMIN.studentId(), ADMIN.email());
        order.verify(transaction).get(admins);
        order.verify(transaction).update(admins, Map.of("activeCount", 3L, "updatedAt", CREATED_AT));
        order.verify(transaction).create(eq(user), anyMap());
    }

    @Test
    void 운영진_수_문서가_없으면_기존_활성_운영진을_세어서_생성한다() throws Exception {
        DocumentReference admins = mock(DocumentReference.class);
        DocumentSnapshot state = mock(DocumentSnapshot.class);
        givenAdminState(admins, state);
        Query adminQuery = mock(Query.class);
        Query activeProjection = mock(Query.class);
        QuerySnapshot snapshot = mock(QuerySnapshot.class);
        QueryDocumentSnapshot active = mock(QueryDocumentSnapshot.class);
        QueryDocumentSnapshot inactive = mock(QueryDocumentSnapshot.class);
        when(users.whereEqualTo("role", "ADMIN")).thenReturn(adminQuery);
        when(adminQuery.select("isActive")).thenReturn(activeProjection);
        when(transaction.get(activeProjection)).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.getDocuments()).thenReturn(List.of(active, inactive));
        when(active.get("isActive")).thenReturn(true);
        when(inactive.get("isActive")).thenReturn(false);

        repository.register(ADMIN, ACTOR_ID, NOW);

        var order = inOrder(transaction);
        order.verify(transaction).get(admins);
        order.verify(transaction).get(activeProjection);
        order.verify(transaction).create(admins, Map.of("activeCount", 2L, "updatedAt", CREATED_AT));
        order.verify(transaction).create(eq(user), anyMap());
    }

    @Test
    void 중복_회원이면_어떤_문서도_생성하지_않는다() throws Exception {
        when(identities.requireAvailable(transaction, GENERAL.studentId(), GENERAL.email()))
                .thenThrow(new ApiException(AuthErrorCode.EMAIL_ALREADY_EXISTS));

        assertThatThrownBy(() -> repository.register(GENERAL, ACTOR_ID, NOW))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AuthErrorCode.EMAIL_ALREADY_EXISTS);
        verify(transaction, never()).create(any(DocumentReference.class), anyMap());
        verify(identities, never()).createKeys(any(), any(), any(), any());
    }

    @Test
    void 운영진_수_데이터가_잘못되면_회원_생성을_실패시킨다() {
        DocumentReference admins = mock(DocumentReference.class);
        DocumentSnapshot state = mock(DocumentSnapshot.class);
        givenAdminState(admins, state);
        when(state.exists()).thenReturn(true);
        when(state.get("activeCount")).thenReturn(-1L);

        assertThatThrownBy(() -> repository.register(ADMIN, ACTOR_ID, NOW))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("활성 운영진 수");
        verify(transaction, never()).create(any(DocumentReference.class), anyMap());
    }

    private void givenAdminState(DocumentReference admins, DocumentSnapshot state) {
        CollectionReference authState = mock(CollectionReference.class);
        when(firestore.collection("authState")).thenReturn(authState);
        when(authState.document("admins")).thenReturn(admins);
        when(transaction.get(admins)).thenReturn(ApiFutures.immediateFuture(state));
    }
}
