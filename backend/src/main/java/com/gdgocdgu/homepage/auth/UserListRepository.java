package com.gdgocdgu.homepage.auth;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import com.google.cloud.firestore.Query;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Repository;

/** 관리 화면에서 조회하는 회원 필드만 읽는다. */
@Repository
class UserListRepository {

    private final Firestore firestore;
    private final String usersCollection;
    private final String googleSubjectField;
    private final String activeField;

    UserListRepository(@Lazy Firestore firestore,
                       @Value("${AUTH_USERS_COLLECTION:}") String usersCollection,
                       @Value("${AUTH_GOOGLE_SUB_FIELD:}") String googleSubjectField,
                       @Value("${AUTH_USER_ACTIVE_FIELD:}") String activeField) {
        this.firestore = firestore;
        this.usersCollection = usersCollection;
        this.googleSubjectField = googleSubjectField;
        this.activeField = activeField;
    }

    List<Member> findByRole(String role) {
        if (usersCollection.isBlank() || googleSubjectField.isBlank() || activeField.isBlank()) {
            throw new IllegalStateException("Firestore 회원 조회 설정이 비어 있습니다.");
        }
        Query query = firestore.collection(usersCollection)
                .select("name", "studentId", "email", "googleEmail", googleSubjectField,
                        "role", "cohort", activeField, "privacyState");
        if (role != null) {
            query = query.whereEqualTo("role", role);
        }

        // privacyState가 없는 기존 회원도 포함하려고 조회 후 삭제 상태를 확인한다.
        return FirestoreFutures.await(query.get()).getDocuments().stream()
                .filter(document -> !"DELETING".equals(document.get("privacyState"))
                        && !"DELETED".equals(document.get("privacyState")))
                .map(this::readMember)
                .toList();
    }

    private Member readMember(DocumentSnapshot document) {
        String name = document.getString("name");
        String role = document.getString("role");
        Boolean active = document.getBoolean(activeField);
        if (name == null || name.isBlank() || active == null
                || (!"ADMIN".equals(role) && !"GENERAL".equals(role))) {
            throw new IllegalStateException("Firestore 회원의 이름, 관리 유형 또는 활성 상태가 올바르지 않습니다.");
        }
        String subject = document.getString(googleSubjectField);
        boolean connected = subject != null && !subject.isBlank();
        return new Member(document.getId(), name, document.getString("studentId"), document.getString("email"),
                connected ? document.getString("googleEmail") : null, role, document.getLong("cohort"),
                active, connected);
    }

    record Member(String userId, String name, String studentId, String email, String googleEmail,
                  String role, Long cohort, boolean isActive, boolean googleConnected) {
    }
}
