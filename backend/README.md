# backend

Spring Boot(Java)로 만든 백엔드입니다. Cloud Run에 배포하며, 데이터를 쓰는 서버는 이 backend 하나뿐입니다.

| 항목 | 내용 |
|---|---|
| 담당 팀 | Homepage-BE (`homepage-be`) |
| PR 영역 라벨 | `area:backend` |
| CI | `.github/workflows/ci-backend.yml` (Homepage-BE가 작성 · 관리) |
| 스택 · 도구 | Spring Boot 4.1, Java 25, Gradle 9.9 |
| 로컬 주소 | http://localhost:8080 (Docker 컨테이너) |

## 빌드 · 실행

`backend/` 폴더에서 실행합니다. Gradle은 따로 설치하지 않고 함께 들어 있는 `./gradlew`를 씁니다(Windows 명령 프롬프트는 `gradlew.bat`).

```bash
./gradlew test       # 테스트
./gradlew bootRun    # 서버 실행 (프로필 local, 포트 8080)
```

확인 주소: http://localhost:8080/api/v1/health

실제 Google ID 토큰을 검증하려면 프론트에서 사용하는 Google OAuth 웹 클라이언트 ID를 `GOOGLE_CLIENT_ID` 환경변수에 설정합니다. `abc`처럼 형식이 잘못된 토큰을 거절하는 테스트는 이 설정 없이 실행할 수 있습니다. `backend/`의 PowerShell에서 아래처럼 서버를 실행할 수 있습니다.

```powershell
$env:GOOGLE_CLIENT_ID = '여기에 Google OAuth 웹 클라이언트 ID 입력'
.\gradlew.bat bootRun
```

### Google 로그인 회원 조회 확인

- [Firestore 데이터 모델의 AUTH-OPS 섹션](docs/firestore-data-model.md#auth-ops)에서 회원 컬렉션과 필드 타입을 확인할 수 있습니다.
- 로컬 Firestore를 쓸 때는 `FIRESTORE_EMULATOR_HOST`에 에뮬레이터 주소(예: `localhost:8180`)를, `GOOGLE_CLOUD_PROJECT`에 에뮬레이터의 프로젝트 ID를 설정합니다.
- `AUTH_USERS_COLLECTION`, `AUTH_GOOGLE_SUB_FIELD`, `AUTH_USER_ACTIVE_FIELD`는 회원 컬렉션, Google 계정 ID(`sub`) 필드, 활성 여부 필드 이름입니다. 활성 여부 필드는 Firestore의 Boolean 값(`true` 또는 `false`)이어야 합니다.
- 실제 Google 토큰과 Firestore 없이 회원 조회 분기를 확인하려면 `backend/`의 PowerShell에서 `./gradlew.bat test --tests "*AuthMemberLookupTest"`를 실행합니다.

### Google 로그인 세션 발급 확인

- 활성 회원 문서에는 `googleSub`와 `isActive: true` 외에 `name`과 `role` (`GENERAL` 또는 `ADMIN`)이 필요합니다. `userId`는 Firestore 문서 ID를 사용합니다. 발급된 세션은 `authSessions`에 저장합니다.
- `AUTH_ACCESS_TOKEN_SECRET`에는 무작위 32바이트 이상을 Base64로 인코딩한 값을 설정합니다. Git Bash에서 `openssl rand -base64 32`로 생성할 수 있습니다. VS Code로 실행한다면 로컬 `.env`에 키를 두고 실행 설정에 `"envFile": "${workspaceFolder}/.env"`를 지정합니다. 배포 환경에서는 환경별 비밀값을 사용합니다.
- 브라우저 출처는 local에서 `http://localhost:5173`과 `http://127.0.0.1:5173`, dev와 prod에서 각 홈페이지 주소를 허용합니다. 필요하면 `AUTH_ALLOWED_ORIGINS`에 쉼표로 구분한 주소를 설정합니다. refresh 쿠키는 local에서 HTTP 테스트를 지원하고, dev와 prod에서는 `Secure`가 적용됩니다.

### 로그인 갱신 · 로그아웃 확인

- `POST /api/v1/auth/refresh` (API-AUTH-002): refresh 쿠키의 앞부분(세션 ID)으로 `authSessions` 문서를 찾고, 쿠키 전체의 해시가 `refreshTokenHash`와 같은지 봅니다. 무효화(`revokedAt`) · 최종 만료(`expiresAt`) · 회원 비활성화 · `authVersion` 변경을 차례로 확인한 뒤 access token만 새로 줍니다. 수명은 15분과 최종 만료까지 남은 시간 중 짧은 쪽이고, 쿠키는 다시 보내지 않습니다. 확인하는 사이 최종 만료가 지나면 토큰을 만들기 직전에 다시 확인해 `SESSION_EXPIRED`를 줍니다.
- `POST /api/v1/auth/logout` (API-AUTH-003): 쿠키가 맞으면 세션의 `revokedAt` · `deleteAfter`를 지금으로 적고, 쿠키가 없거나 맞지 않아도 200과 함께 쿠키를 지웁니다. 무효화가 실패하면 쿠키는 지우되 `500 INTERNAL_ERROR`로 알립니다(서버 세션이 남아 있는데 성공이라고 답하지 않음).
- Firestore 없이 분기를 확인하려면 `backend/`의 PowerShell에서 `./gradlew.bat test --tests "*AuthRefreshLogoutTest"`를 실행합니다.

### 지원 중복 방지 키

- `RECRUIT_KEY_HMAC_SECRET`에는 무작위 32바이트 이상을 Base64로 인코딩한 값을 설정합니다. Git Bash에서 `openssl rand -base64 32`로 생성할 수 있습니다. `AUTH_ACCESS_TOKEN_SECRET`과 다른 값을 쓰고, dev와 prod도 서로 다른 값을 씁니다.
- 값이 비어 있어도 서버는 시작하지만 중복 확인(API-RCT-003)은 500으로 실패합니다.
- 모집 중에는 이 값을 바꾸지 않습니다. 바꾸면 기존 지원자의 키와 맞지 않아 같은 학번이 다시 지원할 수 있습니다.

### 회원 등록 중복 방지 키

- `AUTH_IDENTITY_KEY_HMAC_SECRET`에는 무작위 32바이트 이상을 Base64로 인코딩한 값을 설정합니다. Git Bash에서 `openssl rand -base64 32`로 생성할 수 있습니다. 로그인 JWT 및 지원서 중복 방지 비밀값과 구분하고, 개발 · 운영 환경마다 별도로 관리합니다.
- 학번과 정규화한 이메일의 HMAC-SHA256 문서 ID를 `userIdentityKeys`에서 확인합니다. 키가 없는 기존 회원도 검사하며 회원 생성과 두 키의 생성은 같은 Firestore 트랜잭션에서 처리합니다. 회원 키가 만들어진 뒤에는 기존 키와 일치하도록 비밀값을 유지합니다.
- 비밀값이 없어도 서버는 시작하지만 회원 등록의 중복 방지 키 생성은 실패합니다. 실제 Firestore에 연결하기 전에 기존 회원의 식별 키를 준비해야 합니다.
- Firestore 없이 중복 검사와 키 생성 규칙을 확인하려면 `./gradlew.bat test --tests "*UserIdentity*Test"`를 실행합니다.

### 공통 메일 발송 (AUTH · RCT)

`common.mail.MailSender`는 메일 수신자, 제목, 본문을 받아 발송 결과(`SENT`, `FAILED`, `UNKNOWN`)를 반환합니다. 발송 상태 저장과 업무 처리는 호출하는 영역에서 담당합니다. `SENT`는 메일 서버의 발송 수락이며 수신함 도착을 의미하지 않습니다.

- local 프로필은 Mailpit SMTP(`localhost:1025`, `MAILPIT_HOST` · `MAILPIT_PORT`로 변경 가능)를 사용합니다. Mailpit UI인 `http://localhost:8025`에서 테스트 메일을 볼 수 있습니다.
- dev · prod 프로필은 동아리 Gmail 계정의 Gmail API를 사용합니다. Google Cloud에서 Gmail API를 활성화하고 메일 발송용 OAuth 클라이언트에 `gmail.send` 권한을 승인한 뒤 다음 설정을 등록합니다.

| 환경변수 | 용도 |
| --- | --- |
| `MAIL_FROM_ADDRESS` | 권한을 승인한 동아리 대표 발신 · 회신 이메일 |
| `GMAIL_OAUTH_CLIENT_ID` | 메일 발송용 OAuth 클라이언트 ID |
| `GMAIL_OAUTH_CLIENT_SECRET` | 메일 발송용 OAuth 클라이언트 보안 비밀번호 |
| `GMAIL_OAUTH_REFRESH_TOKEN` | 동아리 Gmail 계정의 발송 권한 갱신 토큰 |

OAuth 비밀값은 Secret Manager 또는 로컬 비공개 환경변수에 보관합니다. 설정이 없는 경우 발송은 `MAIL_AUTH_FAILED`로 실패하지만 기존 서버 기능은 시작할 수 있습니다. 초대 링크의 프론트엔드 주소는 프로필 기본 주소(`localhost:5173`, `dev.gdgoc-dgu.com`, `gdgoc-dgu.com`)를 사용하며 필요하면 `AUTH_INVITATION_FRONTEND_BASE_URL`로 지정합니다.

메일 발송 중 응답을 확인하지 못한 경우 `UNKNOWN`을 반환하며 발송 함수에서 자동 재시도하지 않습니다. 실제 확정·기록 처리는 초대 발송 상태 기록 단계에서 연결합니다. [Gmail API 발송 안내](https://developers.google.com/workspace/gmail/api/guides/sending)

### Firestore 에뮬레이터

local 프로필은 Firestore 에뮬레이터(`localhost:8180`, 프로젝트 `demo-gdgoc`)에 연결합니다. 실제 Firestore에는 닿지 않습니다. 에뮬레이터를 켜지 않아도 서버는 뜨지만, DB를 쓰는 API는 실패합니다.

에뮬레이터는 `infra/firebase/` 폴더에서 실행합니다. Node.js와 Java 21 이상이 필요합니다.

```bash
npx firebase-tools@15.36.0 emulators:start --only firestore --project demo-gdgoc
```

- 데이터 확인 화면: http://localhost:4000/firestore
- 에뮬레이터를 끄면 데이터가 사라집니다.
- 다른 주소의 에뮬레이터를 쓰려면 환경변수 `FIRESTORE_EMULATOR_HOST`(예: `localhost:8180`)를 지정합니다.
- `FirestoreEmulatorConnectionTest`는 에뮬레이터가 켜져 있을 때만 실행되고, 꺼져 있으면 건너뜁니다. CI(`ci-backend.yml`)는 에뮬레이터를 띄운 채 테스트하므로 항상 실행됩니다.

dev · prod 프로필은 Cloud Run 서비스 계정(ADC)으로 각 GCP 프로젝트(dev: `dev-gdgoc-dgu-homepage`, prod: `gdgoc-dgu-homepage`)의 Firestore에 연결합니다. 서비스 계정 키 파일은 쓰지 않습니다.

### Cloud Storage (게시글 첨부)

local 프로필은 Storage 에뮬레이터(`localhost:9199`)에 연결합니다. 첨부파일(API-BRD-009 · 010)을 로컬에서 써 볼 때만 필요하고, 켜지 않아도 나머지 API는 그대로 동작합니다. `infra/firebase/` 폴더에서 함께 켭니다.

```bash
npx firebase-tools@15.36.0 emulators:start --only firestore,storage --project demo-gdgoc
```

- 다른 주소의 에뮬레이터를 쓰려면 환경변수 `FIREBASE_STORAGE_EMULATOR_HOST`(예: `localhost:9199`)를 지정합니다.
- 테스트는 파일 본문을 메모리에 두므로 Storage 에뮬레이터가 없어도 됩니다.
- dev · prod의 버킷과 권한: [BRD 데이터 모델 6절](./docs/brd-data-model.md)

### AI 채점 (API-RCT-028)

- `POST /internal/scoring`은 Cloud Tasks가 호출하는 내부 API입니다. dev · prod에서는 `tasks-invoker` 서비스 계정의 OIDC 토큰만 통과하고(`app.internal-auth`), local에서는 인증을 끕니다.
- local은 AI 서버를 `http://localhost:8000`으로 호출합니다. 다른 주소를 쓰려면 `AI_BASE_URL`을 지정합니다. dev · prod는 Cloud Run 서비스 계정(ADC)의 Google ID 토큰을 붙여 각 환경의 `ai` 서비스를 호출합니다.
- `FirestoreScoringRepositoryEmulatorTest`는 에뮬레이터가 켜져 있을 때만 실행됩니다.

### 멈춘 채점 재처리 (API-RCT-031)

- `POST /internal/jobs/scoring-recovery`는 Cloud Scheduler가 모집 시즌에 10분마다 호출합니다(`/internal/**` OIDC 인증, 본문 없음). 응답은 `{"success":true,"data":{"requeued":N}}`입니다.
- `PENDING`(`requestedAt`) 5분 초과, `RUNNING`(`startedAt`) 10분 초과 지원서를 상태별로 최대 100건씩 찾아, 트랜잭션에서 여전히 멈춘 상태인지 확인한 뒤 `PENDING`으로 되돌리고 큐에 다시 등록합니다. `RUNNING`에서 되돌리면 시도 1회로 세고, 3회를 넘으면 `FAILED`(`SCORING_TIMEOUT`)로 저장하고 등록하지 않습니다. 삭제된 지원서(`deleted=true`)는 조회에서 제외하고, `scoring.criteriaVersion`이 없으면 `CRITERIA_NOT_FOUND`, 숫자가 아니면 `APPLICATION_INVALID`로 `FAILED` 저장해 다음 조회 묶음을 계속 차지하지 않게 합니다.
- 두 조회에 복합 색인이 필요합니다(`infra/firebase/firestore.indexes.json`). **에뮬레이터는 색인을 검사하지 않으므로 dev 배포 전에 색인을 먼저 배포해야 합니다.** 색인이 없으면 dev에서 이 API가 500을 돌려줍니다.

### 일일 작업 (API-RCT-030)

- `POST /internal/jobs/daily`는 Cloud Scheduler가 매일 0시(KST)에 호출합니다(`/internal/**` OIDC 인증, 본문 없음). 응답은 `{"success":true,"data":{"opened":N,"closed":N}}`입니다.
- 기간에 따라 회차의 `status`를 `SCHEDULED → OPEN`, `OPEN → CLOSED`로 저장합니다. 지원 접수는 매 요청 시각으로 판단하므로 이 작업이 늦어도 지원에는 영향이 없습니다.
- 저장하지 못한 회차가 있으면 500을 돌려줍니다. 다음 실행이 하루 뒤이므로 Scheduler 작업에 재시도를 설정합니다. 여러 번 호출해도 결과는 같습니다.

### 평가 기준 · 재채점 (API-RCT-012 · 013 · 014)

- 세 API 모두 운영진 전용(`@AdminOnly`)입니다. 토큰이 없으면 401, 일반 회원이면 403입니다.
- 013은 저장할 때마다 새 기준 버전을 만들고, 같은 트랜잭션에서 회차의 `currentCriteriaVersion`을 올립니다. 항목이 참조하는 문항은 `publishedFormVersion`의 폼(게시 전이면 `latestFormVersion`의 폼)에 있어야 하고, 길이 · 개수 제한은 AI `/grading` 요청과 같습니다(`GradingLimits`).
- 013 응답의 `needsRescore`는 `count()` 집계라 복합 색인 `applications (rid, deleted, scoring.criteriaVersion)`이 필요합니다. 색인이 없으면 저장은 성공하고 `needsRescore`만 `null`이 됩니다.
- 014는 먼저 채점할 수 있는 지원서인지 검사해, 반드시 실패할 지원서(예: 현재 기준의 문항이 없는 예전 지원폼으로 낸 지원서)는 기존 점수를 두고 409로 거절합니다.
- 014는 지원서를 현재 기준 버전의 `PENDING`으로 되돌리고 이전 결과를 비운 뒤(`items: []`, 나머지 `null`) 채점 작업을 등록하고 202를 돌려줍니다. 늦게 도착한 이전 버전 작업은 RCT-028이 `SKIPPED_STALE`로 버립니다.
- 409 조건 등 세부 규칙: [RCT 데이터 모델](./docs/rct-data-model.md)

### 필요한 것

- **Java 17 이상**이 PC에 하나 설치되어 있어야 합니다. `./gradlew` 자체를 실행하는 데 씁니다.
- 빌드에 쓰는 **JDK 25는 설치하지 않아도 됩니다.** PC에 없으면 처음 실행할 때 Gradle이 자동으로 내려받습니다. 이미 JDK 25가 설치되어 있으면 그것을 쓰고 받지 않습니다.
- **디스크 여유 공간 약 1GB.** 처음 실행할 때 JDK 25(약 430MB), Gradle 본체, 라이브러리를 사용자 폴더의 `.gradle` 아래(Windows: `C:\Users\<이름>\.gradle`)에 내려받습니다. 처음 한 번은 몇 분 걸립니다.

### 내려받기가 실패할 때

| 증상 | 조치 |
|---|---|
| 디스크 공간 부족으로 JDK · Gradle을 받다가 실패 | 공간을 확보하거나, 환경변수 `GRADLE_USER_HOME`을 여유 있는 드라이브의 폴더로 지정합니다. `.gradle` 폴더 전체가 그 위치를 쓰게 됩니다. 같은 PC의 다른 Gradle 프로젝트(Android Studio 등)도 새 위치를 쓰게 됩니다. |
| 한 번 실패한 뒤 다시 실행해도 JDK 관련 오류가 남 | 받다 만 파일이 남은 경우입니다. `.gradle/jdks` 폴더를 지우고 다시 실행합니다. |
| 회사 · 학교 네트워크에서 내려받기가 막힘 | JDK 25(Eclipse Temurin 등)를 직접 설치합니다. 설치되어 있으면 자동 내려받기를 하지 않습니다. |

## 지킬 것

- Firestore와 Cloud Storage에 쓰는 일은 backend만 합니다.
- 프론트엔드가 전달한 Google ID 토큰을 Spring Boot에서 직접 검증합니다. 검증한 Google 계정에 연결된 활성 회원을 확인한 뒤 서비스 로그인 세션을 발급합니다.
- 모든 엔드포인트에서 권한(비회원 / 회원 / 운영진)을 검사합니다. 운영진은 역할이 Lead 또는 Core인 사용자이고, 둘의 권한은 같습니다.
- 개인정보를 로그, 응답, 에러 메시지에 싣지 않습니다.
- ai 서비스는 backend만 호출합니다.
- API 키, 서비스 계정 키, 실제 지원자·회원 정보를 코드에 넣지 않습니다.

## 코드 작성 규칙

- controller는 URL 연결, 요청 받기, 형식 검사(`@Valid`), service 호출, 응답·상태 코드 반환만 합니다.
- 업무 규칙 판단, 계산, DB 접근(repository 호출)은 service에 둡니다. controller가 repository를 직접 부르지 않습니다.
- 호출 방향은 controller → service → repository 하나뿐입니다. 층을 건너뛰지 않습니다.
- service는 `HttpServletRequest` 같은 웹 프레임워크 객체를 받지 않습니다.
- 409, 400 같은 실패 응답은 controller의 if문이 아니라, service가 던진 예외를 `@RestControllerAdvice`가 상태 코드로 바꿉니다.
- 데이터 하나에 딸린 규칙은 엔티티의 메서드로 둘 수 있습니다(예: `Recruit.isClosed()`).

```java
@GetMapping("/teams/posts")
ApiResponse<TeamPostPage> list(@RequestParam int page, @RequestParam int size) {
    return ApiResponse.ok(teamPostService.list(page, size));
}
```

코드 구조 확인 항목: [작업 규칙 › 4-5. backend · ai 코드 구조 확인](../RULEBOOKS/contributing.md#4-5-backend--ai-코드-구조-확인)

## 관련 문서

- [작업 규칙](../RULEBOOKS/contributing.md)
- [머지 규칙](../RULEBOOKS/merge-rules.md)
- [실행 · 배포](../RULEBOOKS/local-and-deploy.md)
