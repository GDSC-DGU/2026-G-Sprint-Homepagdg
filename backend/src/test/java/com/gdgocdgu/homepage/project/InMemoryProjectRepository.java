package com.gdgocdgu.homepage.project;

import java.util.List;
import java.util.Optional;

/** DB 없이 서비스 규칙을 확인할 때 쓰는 저장소. Firestore 구현과 같은 조건으로 거른다. */
record InMemoryProjectRepository(List<Project> projects) implements ProjectRepository {

    static InMemoryProjectRepository of(Project... projects) {
        return new InMemoryProjectRepository(List.of(projects));
    }

    @Override
    public List<Project> findAllPublic() {
        return projects.stream().filter(project -> project.isPublic() && !project.deleted()).toList();
    }

    @Override
    public List<Project> findAllNotDeleted() {
        return projects.stream().filter(project -> !project.deleted()).toList();
    }

    @Override
    public Optional<Project> findById(String projectId) {
        return projects.stream().filter(project -> project.projectId().equals(projectId)).findFirst();
    }
}
