package com.gdgocdgu.homepage.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.google.api.core.ApiFutures;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import com.google.cloud.firestore.QueryDocumentSnapshot;
import com.google.cloud.firestore.QuerySnapshot;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class UserListRepositoryTest {

    private final Firestore firestore = mock(Firestore.class);
    private final Query query = mock(Query.class);
    private final UserListRepository repository = new UserListRepository(firestore, "members", "subject", "active");

    @BeforeEach
    void setUp() {
        CollectionReference users = mock(CollectionReference.class);
        when(firestore.collection("members")).thenReturn(users);
        when(users.select("name", "studentId", "email", "googleEmail", "subject", "role", "cohort", "active",
                "privacyState")).thenReturn(query);
    }

    @Test
    void 역할을_지정하면_Firestore에서_해당_역할만_조회한다() {
        Query admins = mock(Query.class);
        when(query.whereEqualTo("role", "ADMIN")).thenReturn(admins);
        QuerySnapshot snapshot = mock(QuerySnapshot.class);
        when(admins.get()).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.getDocuments()).thenReturn(List.of());

        assertThat(repository.findByRole("ADMIN")).isEmpty();
        verify(query, never()).get();
    }

    @Test
    void 기존_회원과_비활성_회원은_포함하고_개인정보_삭제_중이거나_삭제된_회원은_제외한다() {
        QueryDocumentSnapshot legacy = mock(QueryDocumentSnapshot.class);
        when(legacy.getId()).thenReturn("usr_1");
        when(legacy.getString("name")).thenReturn("기존 회원");
        when(legacy.getString("role")).thenReturn("ADMIN");
        when(legacy.getBoolean("active")).thenReturn(true);
        when(legacy.getString("subject")).thenReturn("google-id");
        QueryDocumentSnapshot inactive = mock(QueryDocumentSnapshot.class);
        when(inactive.getId()).thenReturn("usr_2");
        when(inactive.getString("name")).thenReturn("비활성 회원");
        when(inactive.getString("role")).thenReturn("GENERAL");
        when(inactive.getBoolean("active")).thenReturn(false);
        when(inactive.getString("googleEmail")).thenReturn("old@example.com");
        QueryDocumentSnapshot deleting = mock(QueryDocumentSnapshot.class);
        when(deleting.get("privacyState")).thenReturn("DELETING");
        QueryDocumentSnapshot deleted = mock(QueryDocumentSnapshot.class);
        when(deleted.get("privacyState")).thenReturn("DELETED");
        QuerySnapshot snapshot = mock(QuerySnapshot.class);
        when(query.get()).thenReturn(ApiFutures.immediateFuture(snapshot));
        when(snapshot.getDocuments()).thenReturn(List.of(legacy, inactive, deleting, deleted));

        var members = repository.findByRole(null);

        assertThat(members).extracting(UserListRepository.Member::userId).containsExactly("usr_1", "usr_2");
        assertThat(members.getFirst().googleConnected()).isTrue();
        assertThat(members.getLast().isActive()).isFalse();
        assertThat(members.getLast().googleConnected()).isFalse();
        assertThat(members.getLast().googleEmail()).isNull();
    }
}
