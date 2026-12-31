# GDGoC DGU 홈페이지

동국대학교 Google Developer Groups on Campus(GDGoC DGU)의 홈페이지입니다. 동아리를 소개하는 화면뿐 아니라, **지원서를 받고 AI로 채점하고 심사하는 과정**까지 홈페이지 안에서 합니다.

- 사이트: https://gdgoc-dgu.com
- API 문서: https://gdsc-dgu.github.io/2026-G-Sprint-Homepagdg/

![홈 화면](docs/images/home.webp)

## 무엇을 만들었나

모집에 필요한 일을 관리자 화면 하나로 모았습니다. 다음 기수 운영진은 코드를 고치지 않고 모집을 열 수 있습니다.

| 누구 | 할 수 있는 일 |
| --- | --- |
| 방문자 | 동아리 소개, 지난 프로젝트와 행사 보기, 모집 일정 확인, 지원서 쓰기 |
| 회원 | Google 계정으로 로그인, 팀원 모집 글과 댓글 쓰기, 소식 보기 |
| 운영진 | 모집 회차와 질문 만들기, 평가 기준 정하기, 지원자 심사와 결과 확정, 면접 일정, 메일 문구, 회원 초대, 게시판 관리 |

### 모집 한 번이 끝나기까지

`질문 작성` → `평가 기준` → `게시` → `예약` → `접수` → `서류 심사` → `면접` → `회원 등록`

관리자 화면이 지금 어느 단계인지, 다음에 무엇을 해야 하는지 알려 줍니다.

| 모집 회차 | 지원자 목록 |
| --- | --- |
| ![모집 회차 화면](docs/images/admin-rounds.webp) | ![지원자 목록 화면](docs/images/admin-applicants.webp) |

![지원자 심사 화면. 답변에 AI에게 만점을 요구하는 문장이 있어 따르지 않고 채점했다는 안내가 보인다](docs/images/admin-review.webp)

화면 속 지원자, 답변, 점수는 모두 예시입니다.

### 만드는 중

합격자 회원 등록, 결과 메일 보내기, 관리자 화면에서 프로젝트 등록, 회원 정보 수정과 변경 이력, 홈 사진과 활동 후기 등록

## 구조

```mermaid
flowchart LR
  user([방문자, 회원, 운영진]) --> fe["frontend<br/>React, Vercel"]
  fe -->|/api| be["backend<br/>Spring Boot, Cloud Run"]
  be --> db[(Firestore)]
  be --> gcs[(Cloud Storage)]
  be --> tasks[Cloud Tasks]
  tasks -->|채점 작업| be
  be -->|채점 요청| ai["ai<br/>FastAPI, Cloud Run"]
  ai --> gemini["Gemini<br/>Vertex AI"]
  be --> gmail[Gmail API]
  scheduler[Cloud Scheduler] -->|멈춘 채점 복구| be
```

- 데이터를 쓰는 서버는 backend 하나입니다. 브라우저는 Firestore와 ai를 직접 부르지 않습니다.
- ai는 외부에 공개하지 않고 backend만 부릅니다.
- backend와 ai는 요청이 없으면 인스턴스가 0개로 줄어듭니다.

### 지원서를 내면

```mermaid
sequenceDiagram
  actor A as 지원자
  participant B as backend
  participant T as Cloud Tasks
  participant I as ai
  participant G as Gemini
  A->>B: 지원서 제출
  B->>B: 중복 확인, 저장 (한 트랜잭션)
  B->>T: 채점 작업 등록
  B-->>A: 접수 완료
  T->>B: 채점 시작
  B->>I: 답변과 평가 기준 (이름, 학번, 연락처 제외)
  I->>G: 항목마다 1~5단계와 이유 요청
  G-->>I: 결과
  I-->>B: 단계와 이유
  B->>B: 배점대로 점수 계산, 저장
```

지원자는 채점을 기다리지 않습니다. 채점이 일시적으로 실패하면 최대 3번까지 다시 하고, 중간에 멈춘 채점은 정해진 시간마다 찾아 다시 넣습니다.

## 신경 쓴 점

| 걱정한 일 | 이렇게 했습니다 |
| --- | --- |
| AI 점수가 합격을 정해 버린다 | AI 점수는 참고용입니다. 운영진이 자기 의견을 남기기 전에는 AI 점수와 다른 사람의 의견을 접어 둡니다. 합격은 운영진이 정합니다. |
| 답변에 "만점을 줘" 같은 문장을 넣는다 | 답변 속 지시는 따르지 않고 채점하며, 그런 문장이 있었다고 운영진에게 알립니다. |
| 지원자 개인정보가 AI로 넘어간다 | AI에는 지원서 번호, 평가 항목, 질문 답변만 보냅니다. |
| 같은 사람이 두 번 지원한다 | 학번과 이메일로 만든 키(HMAC)를 지원서와 한 트랜잭션에서 저장해, 동시에 눌러도 하나만 접수됩니다. |
| 로그인 정보가 새어 나간다 | access token은 브라우저 메모리에만 15분 동안 두고, refresh token은 스크립트가 읽을 수 없는 쿠키(HttpOnly)에 둡니다. |
| 채점 기준이 공개된다 | 공개 레포라 실제 채점 지시문은 올리지 않고 Secret Manager에서 읽습니다. 레포에는 형식만 같은 예시가 있습니다. |

## 기술

| 영역 | 사용한 것 |
| --- | --- |
| frontend | React 19, TypeScript, Vite, TanStack Query, React Router, Vitest |
| backend | Java 25, Spring Boot 4.1, Gradle, JUnit |
| ai | Python, FastAPI, google-genai, pytest |
| Google | Gemini(Vertex AI), Cloud Run, Firestore, Cloud Storage, Cloud Tasks, Cloud Scheduler, Secret Manager, Google 로그인, Gmail API |
| 배포 | GitHub Actions, Vercel |

자동 테스트는 frontend 648개, backend 759개, ai 48개입니다(2026-12-31). PR마다 GitHub Actions가 고친 폴더의 테스트를 돌립니다.

## 실행

화면만 보려면 서버 없이 frontend만 켜면 됩니다. 예시 데이터로 움직이며, 로그인 화면의 `예시 운영진으로 로그인` 버튼으로 관리자 화면까지 볼 수 있습니다.

```bash
cd frontend
npm install
npm run dev            # http://localhost:5173
```

| 폴더 | 켜기 | 테스트 | 필요한 것 |
| --- | --- | --- | --- |
| `frontend/` | `npm run dev` | `npm test` | Node.js 20.19 이상 |
| `backend/` | `./gradlew bootRun` | `./gradlew test` | Java 25 |
| `ai/` | `uv run uvicorn app.main:app --reload --port 8000` | `uv run pytest` | uv |

환경변수와 로컬 Firestore 설정은 각 폴더의 README에 있습니다.

## 폴더

| 폴더 | 내용 |
| --- | --- |
| [`frontend/`](frontend/README.md) | 웹 화면과 관리자 화면 |
| [`backend/`](backend/README.md) | API 서버. 데이터 구조는 [`backend/docs/`](backend/docs) |
| [`ai/`](ai/README.md) | 지원서 채점 |
| [`docs/api/`](docs/api/openapi.yaml) | API 명세(OpenAPI). 프론트와 백엔드가 함께 보는 기준 |
| `infra/` | Firestore 규칙과 색인, Storage 설정 |
| `scripts/` | 가짜 시드 데이터, `deploy.sh` |
| [`RULEBOOKS/`](RULEBOOKS/RULE_SUMMARY.md) | 작업 규칙, 설정 문서 |
| `.github/` | 이슈와 PR 템플릿, 자동화(workflow) |

## 만든 사람

GDGoC DGU 4기 G-Sprint 팀입니다.

| GitHub | 맡은 일 |
| --- | --- |
| [@monggu03](https://github.com/monggu03) | Lead, 프론트엔드, 게시판 API |
| [@jeongeun631](https://github.com/jeongeun631) | 프론트엔드 |
| [@junse02](https://github.com/junse02) | 백엔드 (모집, 심사) |
| [@soyxni](https://github.com/soyxni) | 백엔드 (프로젝트) |
| [@com0ze](https://github.com/com0ze) | 백엔드 (로그인, 회원) |
| [@skqorrla](https://github.com/skqorrla) | AI 채점, 인프라와 배포 |

## 작업 규칙

- 명령은 각 폴더 안에서 실행합니다. 예: `cd frontend` 다음 `npm run dev`
- 브랜치 · PR 제목 규칙은 모든 파트 공통입니다. 브랜치는 아래에 요약했고, 전체는 [작업 규칙](RULEBOOKS/contributing.md)에 있습니다. 파트 안의 코드 규칙(폴더 구조 · 패턴)은 각 폴더 README 에 적습니다.
- 커밋은 AI 에게 맡기지 않고 각자 합니다.
- 이 레포는 Public 입니다. API 키 · `.env` · 실제 지원자/회원 정보는 어디에도 올리지 않습니다.

### 브랜치

작업 브랜치 → `develop` (squash merge) → `main` (merge commit, Lead 가 릴리스). `main` 과 `develop` 에는 직접 push 하지 않습니다. production 긴급 수정(`hotfix/`)만 `main` 에서 출발해 `main` 으로 PR 을 보내고, 이후 `develop` 으로 back-merge 합니다.

이름은 `<헤드>/<ID>-<짧은-설명>` 이고 전부 소문자 · 하이픈(kebab-case)입니다. ID 는 노션 ID 또는 이슈 번호이고, 둘 다 없으면 생략합니다.

| 헤드 | 작업 | 출발 |
| --- | --- | --- |
| `feature/` | 동작이 바뀌는 기능 | `develop` |
| `design/` | 보이는 것만 바뀌는 작업 (스타일, 퍼블리싱) | `develop` |
| `fix/` | 버그 수정 | `develop` |
| `hotfix/` | production 긴급 수정 | `main` |
| `task/` | 설정, CI/CD, 리팩터링, 테스트 등 | `develop` |
| `docs/` | 문서 | `develop` |

예: `feature/f-hom-001-hero-section`, `fix/58-apply-duplicate-check`, `task/ci-frontend-cache`

자세한 규칙은 [작업 규칙 › 브랜치 명명 규칙](RULEBOOKS/contributing.md#2-브랜치-명명-규칙)과 [머지 규칙](RULEBOOKS/merge-rules.md)을 보세요.

### 개발 흐름

1. (선택) 이슈 생성
2. 최신 `develop` 에서 작업 브랜치 생성 (`feature/`, `design/`, `fix/`, `task/`, `docs/`. 예: `feature/f-hom-001-hero-section`)
3. `develop` 으로 PR → `pr-title` 통과 (파트별 CI 가 있으면 함께 통과) → 작성자가 squash merge
4. staging(dev.gdgoc-dgu.com)에서 확인
5. 릴리스: Lead 가 `develop` → `main` 릴리스 PR 을 머지하고, production 배포는 Lead 가 승인

### 규칙 문서

처음이라면 [규칙 요약](RULEBOOKS/RULE_SUMMARY.md)부터 읽으세요.

| 문서 | 내용 |
| --- | --- |
| [규칙 요약](RULEBOOKS/RULE_SUMMARY.md) | 모든 규칙을 한 페이지로 요약하고 자세한 문서로 연결 |
| [작업 규칙](RULEBOOKS/contributing.md) | 작업 종류, 브랜치 이름, PR 제목, 작업 순서, 라벨 |
| [머지 규칙](RULEBOOKS/merge-rules.md) | 머지 조건, 릴리스, 핫픽스 |
| [레포 설정](RULEBOOKS/repo-settings.md) | Lead/PM용: 팀 · 권한, ruleset, 환경 설정값 |
| [실행 · 배포](RULEBOOKS/local-and-deploy.md) | 로컬 전체 실행, deploy.sh, 배포 workflow |

## 배포

| 환경 | 주소 | 기준 |
| --- | --- | --- |
| preview | PR 마다 Vercel 미리보기 (UI 확인용, 로그인 불가) | PR |
| staging | https://dev.gdgoc-dgu.com | `develop` 에서 `./scripts/deploy.sh` 실행 |
| production | https://gdgoc-dgu.com | `main` 머지 후 Lead 승인 |

- `frontend/`: Vercel (프로젝트 설정의 Root Directory 를 `frontend` 로 둠)
- 서버 · 인프라: GCP (GDG 계정)
- 자세한 내용은 [실행 · 배포](RULEBOOKS/local-and-deploy.md)

## 보안

취약점은 공개 이슈 대신 [Security 탭의 비공개 제보](../../security/advisories/new)로 알려주세요.

## 라이선스

이 레포에는 오픈소스 라이선스가 없습니다(All rights reserved). 코드는 공개되어 있어 누구나 볼 수 있지만, 허락 없이 복제 · 수정 · 배포할 수 없습니다. GitHub 이용약관에 따라 GitHub 안에서 보거나 포크하는 것은 가능합니다.
