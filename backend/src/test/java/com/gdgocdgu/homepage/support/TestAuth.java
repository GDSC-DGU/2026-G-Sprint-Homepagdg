package com.gdgocdgu.homepage.support;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.gdgocdgu.homepage.common.firestore.FirestoreFutures;
import com.google.api.core.ApiFutures;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.CollectionReference;
import com.google.cloud.firestore.DocumentReference;
import com.google.cloud.firestore.DocumentSnapshot;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/**
 * 운영진 API 테스트가 쓰는 로그인 도우미.
 * 실제 서명 토큰을 만들고, 인증이 읽는 세션 · 회원 문서를 에뮬레이터에 넣거나(seed) mock Firestore에 꾸민다(stub).
 * 테스트 클래스의 @SpringBootTest properties에 USERS_PROPERTY, ACTIVE_PROPERTY, SECRET_PROPERTY를 넣어야 한다.
 */
public final class TestAuth {

    private static final String SIGNING_KEY = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=";
    private static final String USERS = "users";
    private static final String SESSIONS = "authSessions";
    private static final String USER_ID = "test-member";

    /** @SpringBootTest(properties = {TestAuth.USERS_PROPERTY, TestAuth.ACTIVE_PROPERTY, TestAuth.SECRET_PROPERTY}) */
    public static final String USERS_PROPERTY = "AUTH_USERS_COLLECTION=" + USERS;
    public static final String ACTIVE_PROPERTY = "AUTH_USER_ACTIVE_FIELD=isActive";
    public static final String SECRET_PROPERTY = "AUTH_ACCESS_TOKEN_SECRET=" + SIGNING_KEY;

    private TestAuth() {
    }

    /** 에뮬레이터에 해당 역할의 회원과 세션을 저장하고 Authorization 헤더 값을 돌려준다. 에뮬레이터를 비운 뒤에 호출한다. */
    public static String seed(Firestore firestore, String role) {
        String sessionId = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plus(1, ChronoUnit.HOURS);
        Map<String, Object> member = new HashMap<>();
        member.put("name", "테스트 회원");
        member.put("role", role);
        member.put("isActive", true);
        FirestoreFutures.await(firestore.collection(USERS).document(USER_ID).set(member));
        Map<String, Object> session = new HashMap<>();
        session.put("userId", USER_ID);
        session.put("authVersion", 0L);
        session.put("expiresAt", timestamp(expiresAt));
        session.put("revokedAt", null);
        FirestoreFutures.await(firestore.collection(SESSIONS).document(sessionId).set(session));
        return bearer(sessionId, expiresAt);
    }

    /** @MockitoBean Firestore가 해당 역할의 유효한 세션을 돌려주도록 꾸미고 Authorization 헤더 값을 돌려준다. */
    public static String stub(Firestore firestore, String role) {
        String sessionId = UUID.randomUUID().toString();
        Instant expiresAt = Instant.now().plus(1, ChronoUnit.HOURS);

        DocumentSnapshot session = mock(DocumentSnapshot.class);
        when(session.exists()).thenReturn(true);
        when(session.getString("userId")).thenReturn(USER_ID);
        when(session.getTimestamp("expiresAt")).thenReturn(timestamp(expiresAt));
        when(session.get("authVersion")).thenReturn(0L);

        DocumentSnapshot member = mock(DocumentSnapshot.class);
        when(member.exists()).thenReturn(true);
        when(member.getId()).thenReturn(USER_ID);
        when(member.get("isActive")).thenReturn(true);
        when(member.getString("role")).thenReturn(role);

        DocumentReference sessionRef = ref(firestore, SESSIONS, sessionId);
        DocumentReference memberRef = ref(firestore, USERS, USER_ID);
        when(firestore.getAll(sessionRef, memberRef)).thenReturn(ApiFutures.immediateFuture(List.of(session, member)));
        return bearer(sessionId, expiresAt);
    }

    private static DocumentReference ref(Firestore firestore, String collectionName, String id) {
        CollectionReference collection = mock(CollectionReference.class);
        DocumentReference document = mock(DocumentReference.class);
        when(firestore.collection(collectionName)).thenReturn(collection);
        when(collection.document(id)).thenReturn(document);
        return document;
    }

    private static String bearer(String sessionId, Instant expiresAt) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .issuer("gdgoc-dgu-homepage")
                .subject(USER_ID)
                .issuedAt(now)
                .expiresAt(now.plus(15, ChronoUnit.MINUTES))
                .claim("sid", sessionId)
                .build();
        var key = new SecretKeySpec(java.util.Base64.getDecoder().decode(SIGNING_KEY), "HmacSHA256");
        String token = NimbusJwtEncoder.withSecretKey(key).build()
                .encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
        return "Bearer " + token;
    }

    private static Timestamp timestamp(Instant instant) {
        return Timestamp.ofTimeSecondsAndNanos(instant.getEpochSecond(), instant.getNano());
    }
}
