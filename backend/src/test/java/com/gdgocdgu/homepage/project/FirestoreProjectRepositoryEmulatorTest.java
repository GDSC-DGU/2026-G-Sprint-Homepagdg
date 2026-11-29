package com.gdgocdgu.homepage.project;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import com.gdgocdgu.homepage.common.firestore.FirestoreProperties;
import com.gdgocdgu.homepage.support.FirestoreEmulator;
import com.google.cloud.Timestamp;
import com.google.cloud.firestore.Firestore;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * 에뮬레이터에 저장한 문서로 FirestoreProjectRepository의 조회 조건과 필드 변환을 확인한다. 가짜 데이터만 쓴다.
 * 에뮬레이터가 꺼져 있으면 건너뛴다. CI는 에뮬레이터를 띄운 채 실행한다.
 */
@SpringBootTest
class FirestoreProjectRepositoryEmulatorTest {

    @Autowired
    Firestore firestore;
    @Autowired
    FirestoreProperties properties;
    @Autowired
    FirestoreProjectRepository repository;

    @BeforeEach
    void 에뮬레이터를_비운다() throws Exception {
        assumeTrue(FirestoreEmulator.isRunning(properties), "에뮬레이터가 꺼져 있음");
        FirestoreEmulator.clear(properties);
    }

    @Test
    void 공개되고_삭제되지_않은_문서만_읽는다() throws Exception {
        save("prj_public", projectDoc(true, false));
        save("prj_private", projectDoc(false, false));
        save("prj_deleted", projectDoc(true, true));

        List<Project> projects = repository.findAllPublic();

        assertThat(projects).extracting(Project::projectId).containsExactly("prj_public");
    }

    @Test
    void 문서_필드를_Project로_변환한다() throws Exception {
        save("prj_a1b2c3", projectDoc(true, false));

        Project project = repository.findById("prj_a1b2c3").orElseThrow();

        assertThat(project.projectId()).isEqualTo("prj_a1b2c3");
        assertThat(project.title()).isEqualTo("동국 식단 알리미");
        assertThat(project.summary()).isEqualTo("학식 메뉴를 매일 알려주는 서비스");
        assertThat(project.description()).isEqualTo("상세 설명");
        assertThat(project.cohort()).isEqualTo("4.5");
        assertThat(project.members()).containsExactly("테스트 회원1", "테스트 회원2");
        assertThat(project.links()).containsExactly(new Project.Link("GitHub", "https://github.com/example/repo"));
        assertThat(project.createdAt()).isEqualTo(Instant.parse("2026-10-01T00:00:00Z"));
        assertThat(project.createdBy()).isEqualTo("usr_admin01");
        assertThat(project.updatedAt()).isEqualTo(Instant.parse("2026-10-02T03:04:05Z"));
        assertThat(project.updatedBy()).isEqualTo("usr_admin02");
    }

    @Test
    void 관리자_목록_후보는_삭제되지_않은_문서만_공개_비공개_모두_읽는다() throws Exception {
        save("prj_public", projectDoc(true, false));
        save("prj_private", projectDoc(false, false));
        save("prj_deleted", projectDoc(true, true));

        List<Project> projects = repository.findAllNotDeleted();

        assertThat(projects).extracting(Project::projectId)
                .containsExactlyInAnyOrder("prj_public", "prj_private");
    }

    @Test
    void 비공개_문서도_ID로는_찾고_없는_ID는_비어_있다() throws Exception {
        save("prj_private", projectDoc(false, false));

        assertThat(repository.findById("prj_private")).isPresent();
        assertThat(repository.findById("prj_missing")).isEmpty();
    }

    @Test
    void 선택_필드가_없어도_읽는다() throws Exception {
        save("prj_min", Map.of("title", "최소 문서", "isPublic", true, "deleted", false));

        Project project = repository.findById("prj_min").orElseThrow();

        assertThat(project.members()).isEmpty();
        assertThat(project.links()).isEmpty();
        assertThat(project.cohort()).isNull();
        assertThat(project.createdAt()).isNull();
        assertThat(project.createdBy()).isNull();
        assertThat(project.updatedAt()).isNull();
        assertThat(project.updatedBy()).isNull();
    }

    private void save(String id, Map<String, Object> doc) throws Exception {
        firestore.collection(FirestoreProjectRepository.COLLECTION).document(id).set(doc).get();
    }

    private static Map<String, Object> projectDoc(boolean isPublic, boolean deleted) {
        Map<String, Object> doc = new HashMap<>();
        doc.put("title", "동국 식단 알리미");
        doc.put("summary", "학식 메뉴를 매일 알려주는 서비스");
        doc.put("description", "상세 설명");
        doc.put("cohort", "4.5");
        doc.put("members", List.of("테스트 회원1", "테스트 회원2"));
        doc.put("links", List.of(Map.of("label", "GitHub", "url", "https://github.com/example/repo")));
        doc.put("isPublic", isPublic);
        doc.put("deleted", deleted);
        doc.put("createdAt", Timestamp.parseTimestamp("2026-10-01T00:00:00Z"));
        doc.put("createdBy", "usr_admin01");
        doc.put("updatedAt", Timestamp.parseTimestamp("2026-10-02T03:04:05Z"));
        doc.put("updatedBy", "usr_admin02");
        return doc;
    }
}
