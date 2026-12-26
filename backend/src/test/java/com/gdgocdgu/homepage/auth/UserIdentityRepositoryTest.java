package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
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
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class UserIdentityRepositoryTest {

    private static final CreateUserRequest REQUEST = UserRegistrationValidator.validate(
            new CreateUserRequest("테스트 회원", "2099000001", " MEMBER@EXAMPLE.COM ", "GENERAL", 5));

    private final Firestore firestore = mock(Firestore.class);
    private final Transaction transaction = mock(Transaction.class);
    private final CollectionReference users = mock(CollectionReference.class);
    private final Query legacyMembers = mock(Query.class);
    private final QuerySnapshot legacySnapshot = mock(QuerySnapshot.class);
    private final DocumentReference studentKey = mock(DocumentReference.class);
    private final DocumentReference emailKey = mock(DocumentReference.class);
    private final DocumentReference googleKey = mock(DocumentReference.class);
    private final DocumentSnapshot googleDoc = mock(DocumentSnapshot.class);
    private final DocumentSnapshot studentDoc = mock(DocumentSnapshot.class);
    private final DocumentSnapshot emailDoc = mock(DocumentSnapshot.class);
    private final UserIdentityKeyGenerator generator = new UserIdentityKeyGenerator(UserIdentityKeyGeneratorTest.SECRET);
    private final UserIdentityRepository repository = new UserIdentityRepository(firestore, generator, "users");

    @BeforeEach
    void setUp() {
        CollectionReference keys = mock(CollectionReference.class);
        when(firestore.collection("userIdentityKeys")).thenReturn(keys);
        when(keys.document(generator.studentIdKey(REQUEST.studentId()))).thenReturn(studentKey);
        when(keys.document(generator.emailKey(REQUEST.email()))).thenReturn(emailKey);
        when(keys.document(generator.googleKey("test-sub"))).thenReturn(googleKey);
        when(transaction.get(googleKey)).thenReturn(ApiFutures.immediateFuture(googleDoc));
        when(transaction.get(studentKey)).thenReturn(ApiFutures.immediateFuture(studentDoc));
        when(transaction.get(emailKey)).thenReturn(ApiFutures.immediateFuture(emailDoc));
        when(firestore.collection("users")).thenReturn(users);
        when(users.select("studentId", "email")).thenReturn(legacyMembers);
        when(transaction.get(legacyMembers)).thenReturn(ApiFutures.immediateFuture(legacySnapshot));
        when(legacySnapshot.getDocuments()).thenReturn(List.of());
    }

    @Test
    void 기존_회원의_Google_키가_없어도_연결을_해제할_수_있다() throws Exception {
        assertThat(repository.findOwnedGoogleKey(transaction, "test-sub", "usr_test")).isEmpty();
    }

    @Test
    void 본인_소유의_Google_키만_삭제_대상으로_반환한다() throws Exception {
        when(googleDoc.exists()).thenReturn(true);
        when(googleDoc.get("userId")).thenReturn("usr_test");
        when(googleDoc.get("kind")).thenReturn("GOOGLE_SUB");
        assertThat(repository.findOwnedGoogleKey(transaction, "test-sub", "usr_test")).contains(googleKey);
        assertThatThrownBy(() -> repository.findOwnedGoogleKey(transaction, "test-sub", "usr_other"))
                .isInstanceOf(IllegalStateException.class);
        verify(transaction, org.mockito.Mockito.never()).delete(googleKey);
    }

    @Test
    void Google_계정_식별_키가_이미_있으면_연결을_거부한다() {
        when(googleDoc.exists()).thenReturn(true);
        assertGoogleConflict();
        verifyNoInteractions(users);
    }

    @Test
    void 식별_키가_없어도_기존_회원의_Google_계정은_연결할_수_없다() {
        givenLinkedMember(true);
        assertGoogleConflict();
    }

    @Test
    void 미연결_Google_계정의_식별_키를_같은_트랜잭션에서_생성한다() throws Exception {
        givenLinkedMember(false);
        DocumentReference key = repository.requireGoogleAvailable(transaction, "googleSub", "test-sub");
        Timestamp now = Timestamp.ofTimeSecondsAndNanos(1790000000, 0);
        repository.createGoogleKey(transaction, key, "usr_test", now);
        verify(transaction).create(googleKey, Map.of("kind", "GOOGLE_SUB", "userId", "usr_test", "createdAt", now));
    }

    private void givenLinkedMember(boolean linked) {
        Query query = mock(Query.class);
        Query limited = mock(Query.class);
        QuerySnapshot snapshot = mock(QuerySnapshot.class);
        when(users.whereEqualTo("googleSub", "test-sub")).thenReturn(query);
        when(query.limit(1)).thenReturn(limited);
        when(transaction.get(limited)).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.isEmpty()).thenReturn(!linked);
    }

    private void assertGoogleConflict() {
        assertThatThrownBy(() -> repository.requireGoogleAvailable(transaction, "googleSub", "test-sub"))
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(AuthErrorCode.GOOGLE_ACCOUNT_ALREADY_LINKED);
        verifyNoInteractions(googleKey);
    }

    @Test
    void 신규_등록이면_두_식별_키를_반환한다() throws Exception {
        assertThat(check()).isEqualTo(new UserIdentityRepository.RegistrationKeys(studentKey, emailKey));
        verify(transaction).get(studentKey);
        verify(transaction).get(emailKey);
        verify(transaction).get(legacyMembers);
    }

    @Test
    void 학번_키가_이미_있으면_409_학번_중복이다() {
        when(studentDoc.exists()).thenReturn(true);

        expectDuplicate(AuthErrorCode.STUDENT_ID_ALREADY_EXISTS);
        verifyNoInteractions(legacyMembers);
    }

    @Test
    void 이메일_키가_이미_있으면_409_이메일_중복이다() {
        when(emailDoc.exists()).thenReturn(true);

        expectDuplicate(AuthErrorCode.EMAIL_ALREADY_EXISTS);
        verifyNoInteractions(legacyMembers);
    }

    @Test
    void 기존_회원에게_키가_없어도_학번_중복을_거절한다() {
        QueryDocumentSnapshot member = mock(QueryDocumentSnapshot.class);
        when(member.get("studentId")).thenReturn("2099000001");
        when(legacySnapshot.getDocuments()).thenReturn(List.of(member));

        expectDuplicate(AuthErrorCode.STUDENT_ID_ALREADY_EXISTS);
    }

    @Test
    void 기존_회원의_이메일은_정규화하여_비교한다() {
        QueryDocumentSnapshot member = mock(QueryDocumentSnapshot.class);
        when(member.get("email")).thenReturn(" Member@Example.COM ");
        when(legacySnapshot.getDocuments()).thenReturn(List.of(member));

        expectDuplicate(AuthErrorCode.EMAIL_ALREADY_EXISTS);
    }

    @Test
    void 기존_회원의_학번이나_이메일이_비어_있어도_다른_회원의_등록은_가능하다() throws Exception {
        QueryDocumentSnapshot member = mock(QueryDocumentSnapshot.class);
        when(legacySnapshot.getDocuments()).thenReturn(List.of(member));

        assertThat(check()).isEqualTo(new UserIdentityRepository.RegistrationKeys(studentKey, emailKey));
    }

    @Test
    void 두_키는_같은_트랜잭션에서_create로_생성한다() throws Exception {
        UserIdentityRepository.RegistrationKeys availableKeys = check();
        Timestamp now = Timestamp.ofTimeSecondsAndNanos(1790000000, 0);

        repository.createKeys(transaction, availableKeys, "usr_test", now);

        verify(transaction).create(studentKey, Map.of("kind", "STUDENT_ID", "userId", "usr_test", "createdAt", now));
        verify(transaction).create(emailKey, Map.of("kind", "EMAIL", "userId", "usr_test", "createdAt", now));
    }

    private UserIdentityRepository.RegistrationKeys check() throws ExecutionException, InterruptedException {
        return repository.requireAvailable(transaction, REQUEST.studentId(), REQUEST.email());
    }

    private void expectDuplicate(AuthErrorCode code) {
        assertThatThrownBy(this::check)
                .isInstanceOf(ApiException.class)
                .extracting(error -> ((ApiException) error).getErrorCode())
                .isEqualTo(code);
    }
}
