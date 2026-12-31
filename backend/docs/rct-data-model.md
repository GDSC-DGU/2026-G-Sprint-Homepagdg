# RCT(모집 · 지원) Firestore 데이터 모델 — 초안

> 상태: **초안**. 구현 전에 RCT 담당 · AUTH 담당 · FE와 함께 검토합니다.
> 기준: `docs/api/openapi.yaml`의 API-RCT-001 ~ 034 (RCT-021 · 024 · 029 · 005 보강안 포함).
> Firestore는 스키마가 없으므로 이 문서와 backend의 저장 모델 클래스가 사실상의 스키마입니다. 구조를 바꾸면 이 문서도 함께 고칩니다.
> Notion 정리본: [홈페이지 DB 설계](https://app.notion.com/p/41cfc36f5b7b809ca3dadc886603b1b5) — 이 문서가 기준이고, 바꾸면 Notion도 맞춥니다.

## 1. 한눈에 보기

```mermaid
graph TD
  R["recruitments/{rid}<br/>모집 회차"]
  R --> FV["formVersions/{version}<br/>지원폼 버전"]
  R --> CV["criteriaVersions/{version}<br/>평가 기준 버전"]
  R --> K["applicationKeys/{keyId}<br/>중복 방지 키"]
  A["applications/{aid}<br/>지원서"]
  A --> RV["reviews/{userId}<br/>검토 메모"]
  A --> H["history/{autoId}<br/>변경 이력"]
  T["mailTemplates/{key}<br/>메일 템플릿"]
  T --> TV["versions/{version}"]
  J["mailJobs/{jobId}<br/>메일 발송 작업"]
  J --> RC["recipients/{aid}<br/>수신자별 상태"]
  U["users/{userId}<br/>(AUTH 담당)"]
  A -. rid .-> R
  J -. rid .-> R
  RC -. aid .-> A
  RV -. userId .-> U
```

| 컬렉션 | 문서 하나 = | 쓰는 API |
|---|---|---|
| `recruitments` | 모집 회차 1개 (기수당 1개) | RCT-001 · 006 · 007 · 008 · 020 · 030, OPS-008 |
| `recruitments/{rid}/formVersions` | 지원폼 한 버전 | RCT-002 · 009 · 010 · 011 |
| `recruitments/{rid}/criteriaVersions` | 평가 기준 한 버전 | RCT-011 · 012 · 013 · 028 |
| `recruitments/{rid}/applicationKeys` | 학번 또는 이메일 하나의 "사용 중" 표시 | RCT-003 · 005 · 032 · 033 |
| `applications` | 지원서 1건 | RCT-005 · 014 ~ 021 · 024 · 027 ~ 033 |
| `applications/{aid}/reviews` | 운영진 1명의 검토 메모 | RCT-016 · 018 |
| `applications/{aid}/history` | 변경 1건 | RCT-016 · 019 · 020 · 021 · 032 · 033 |
| `mailTemplates` | 템플릿 1종(`DOC_PASS` 등)의 최신본 | RCT-022 · 023 · 034 |
| `mailTemplates/{key}/versions` | 템플릿 한 버전 | RCT-023 · 024 |
| `mailJobs` | 일괄 발송 작업 1건 | RCT-024 · 025 · 026 |
| `mailJobs/{jobId}/recipients` | 작업 안의 수신자 1명 | RCT-025 · 026 · 029 |

## 2. 공통 규칙

- **시각**: Firestore `Timestamp`로 저장하고(UTC), 응답에서 KST(`+09:00`) ISO 8601로 바꿉니다.
- **ID**: 사람이 읽는 접두어 + 무작위 문자열. `rid`만 기수에서 만듭니다.

  | 대상 | 형식 | 예 | 만드는 방법 |
  |---|---|---|---|
  | 모집 회차 | `rct_{cohort}` | `rct_5` | 기수당 1개라 기수로 정함. `create()`가 실패하면 `COHORT_EXISTS` |
  | 지원서 | `a_` + 무작위 12자 | `a_7f3c9k2m1x0q` | 서버 생성 |
  | 발송 작업 | `mj_` + 무작위 12자 | `mj_01h2...` | 서버 생성 |
  | 사용자 | `usr_...` | `usr_001` | AUTH 담당 규칙을 따름 |

- **enum 값**은 명세와 같은 대문자 문자열로 저장합니다(`PENDING`, `PASS` 등).
- **삭제**: 지원서는 지우지 않고 `deleted: true`로 바꿉니다(RCT-033). 실제 삭제는 보존 기간 뒤 OPS-011이 합니다.
- **개인정보**: 지원자 원본 정보는 `applications/{aid}.applicant`에만 둡니다. 문서 ID · 로그 · 이력에는 넣지 않습니다(중복 키는 해시, 이메일 변경 이력은 가림).

## 3. 컬렉션별 필드

### 3-1. `recruitments/{rid}` — 모집 회차

| 필드 | 타입 | 설명 |
|---|---|---|
| `cohort` | number | 기수(양의 정수). 문서 ID와 맞춤 |
| `title` | string | |
| `status` | string | `DRAFT` · `SCHEDULED` · `OPEN` · `CLOSED` (RCT-008 전이표) |
| `closedManually` | boolean | RCT-008로 수동 마감했는지. `applyState: CLOSED_MANUALLY` 판단에 씀 |
| `applyStartAt` · `applyEndAt` | timestamp | 시작 · 종료 시각 모두 포함 |
| `tracks` | string[] | `["BE","FE","AI","Mobile"]` |
| `noticeMarkdown` | string | |
| `posterFileId` | string \| null | OPS-008로 등록한 파일. `posterUrl`은 응답 때 만듦 |
| `latestFormVersion` | number \| null | 가장 최근 폼 버전 (RCT-009 기본 조회) |
| `publishedFormVersion` | number \| null | 게시된 폼 버전. `null`이면 `applyState: NOT_PUBLISHED` |
| `currentCriteriaVersion` | number \| null | 현재 평가 기준 버전. `null`이면 게시 불가(`CRITERIA_NOT_READY`) |
| `stages.DOCUMENT` · `stages.INTERVIEW` | map | `{ confirmed: boolean, confirmedAt, confirmedBy, confirmedByName, unlockedReason }` — RCT-020 전형 확정. `confirmedBy`는 userId, `confirmedByName`은 응답의 `lockedBy`에 쓰는 이름 복사본(RCT-015 · 016 · 020) |
| `membersRegistered` | boolean | RCT-027로 한 명이라도 등록했는지. `true`면 기수 변경 불가(`COHORT_LOCKED`) |
| `createdAt` · `updatedAt` | timestamp | |
| `createdBy` · `updatedBy` | string | userId. 일일 작업(RCT-030)이 바꾸면 `updatedBy`는 `system` |

- `applyState`와 `canApply`는 **저장하지 않고** 매번 계산합니다(RCT-001 · 005 · 030이 같은 함수 사용).
- 지원자 수(`applicationCount`, RCT-006)도 저장하지 않고 `count()` 집계로 구합니다(`rid` 같음 + `deleted == false`, 삭제된 지원서 제외). 회차가 적어 비용이 작습니다.
- **기수 변경(RCT-008)**: 문서 ID가 `rct_{cohort}`라 기수를 바꾸면 ID도 바뀝니다. 그래서 **지원서가 하나도 없을 때만** 허용하고, 한 트랜잭션에서 회차 문서와 `formVersions` · `criteriaVersions` · `applicationKeys`를 새 ID로 옮깁니다. 지원서가 있거나 `membersRegistered`면 `COHORT_LOCKED`, 새 ID가 이미 있으면 `COHORT_EXISTS`.

### 3-2. `recruitments/{rid}/formVersions/{version}` — 지원폼 버전

문서 ID는 버전 번호 문자열(`"3"`).

| 필드 | 타입 | 설명 |
|---|---|---|
| `version` | number | |
| `status` | string | `DRAFT` · `PUBLISHED` |
| `questions` | array\<map\> | `{ questionId, type, title, description, required, maxLength, options[], trackOnly[] }` |
| `updatedAt` · `updatedBy` · `updatedByName` | | RCT-009 응답의 `updatedBy`(이름)를 위해 이름도 복사 |
| `publishedAt` · `publishedBy` | timestamp · string | 게시 때만 |

- 초안 저장(RCT-010)은 할 때마다 새 버전을 만들고, 이미 있는 버전의 문항은 수정하지 않습니다. 여러 운영진이 함께 고쳐도 화면에서 확인한 버전이 그대로 게시됩니다.
- 저장할 때 앞뒤 공백을 지우고, `maxLength`가 없으면 `null`로 둡니다(타입별 상한 100 · 1000 · 2048 적용). 선택형은 항상 `maxLength: null`, 나머지는 `options: []`입니다. 응답에서는 `null`인 `description` · `maxLength`를 뺍니다.
- 게시(RCT-011)는 현재 평가 기준이 쓰는 문항이 모두 그 폼에 있을 때만 됩니다. 한 번 게시한 버전의 `status`는 다른 버전을 게시해도 `PUBLISHED`로 남고, 지원자에게 보이는 버전은 회차의 `publishedFormVersion`으로 판단합니다.
- 문항이 최대 수십 개라 배열 하나로 둡니다(문서 크기 한도 1MiB에 한참 못 미침).

### 3-3. `recruitments/{rid}/criteriaVersions/{version}` — 평가 기준 버전

| 필드 | 타입 | 설명 |
|---|---|---|
| `version` | number | |
| `items` | array\<map\> | `{ itemId, name, questionIds[], guide, weight }` — AI `/grading` 요청과 같은 이름 |
| `createdAt` · `createdBy` | | |

- 저장할 때마다 새 버전을 만들고 `recruitments.currentCriteriaVersion`을 올립니다(같은 트랜잭션).
- 항목의 `questionIds`는 `publishedFormVersion`의 폼에 있는 문항이어야 하고, 게시본이 없으면(게시 전) `latestFormVersion`의 폼으로 검사합니다. 길이 · 개수 제한은 AI `/grading` 요청과 같습니다.
- RCT-013 응답의 `needsRescore`는 같은 회차에서 삭제되지 않았고 `scoring.criteriaVersion`이 새 버전보다 낮은 지원서 전부의 수입니다(`count()` 집계). 채점 상태는 따지지 않습니다. RCT-028은 지원서에 저장된 버전으로만 채점하므로 `PENDING` · `RUNNING` · `FAILED` · `DONE` 모두 RCT-014 재채점이 필요합니다. 저장 뒤에 집계가 실패하면 저장은 성공으로 두고 `null`을 돌려줍니다.

### 3-4. `recruitments/{rid}/applicationKeys/{keyId}` — 중복 지원 방지

| 문서 ID | 예 |
|---|---|
| `sid_` + 해시(정규화 학번) | 학번 앞뒤 공백 제거, 숫자 10자리 |
| `email_` + 해시(정규화 이메일) | 앞뒤 공백 제거 · 소문자 |

| 필드 | 타입 |
|---|---|
| `aid` | string |
| `createdAt` | timestamp |

- 회차 아래에 두므로 "같은 회차에서만" 중복이라는 규칙이 경로로 표현됩니다.
- **RCT-003**: `sid_` 문서가 있는지만 봅니다.
- **RCT-005**: 트랜잭션 안에서 두 키 문서를 읽고, 하나라도 있으면 `APPLICATION_DUPLICATED`, 없으면 지원서와 두 키를 함께 만듭니다. 동시 제출도 한쪽만 성공합니다.
- **RCT-032**: 이전 이메일 키를 지우고 새 키를 만듭니다(트랜잭션). 새 키가 이미 있으면 `APPLICATION_DUPLICATED`.
- **RCT-033**: 지원서를 삭제 상태로 바꾸면서 두 키를 지워 재지원을 허용합니다.
- 해시는 문서 ID에 학번 · 이메일 원문이 드러나지 않게 하려는 것입니다. 학번은 경우의 수가 적어 단순 해시는 되돌리기 쉬우므로 **HMAC-SHA256(서버 비밀 키 `RECRUIT_KEY_HMAC_SECRET`)** 을 쓰고, 결과는 소문자 16진수로 저장합니다. 비밀 키는 환경별로 다르게 두고 모집 중에는 바꾸지 않습니다.

### 3-5. `applications/{aid}` — 지원서

`rid`로 걸러 조회하지만, 관리자 API가 `aid`만으로 접근하므로(`/admin/applications/{aid}`) **최상위 컬렉션**에 둡니다.

| 필드 | 타입 | 설명 |
|---|---|---|
| `rid` · `cohort` | string · number | |
| `formVersion` | number | 제출한 폼 버전 |
| `applicant` | map | `{ name, studentId, major, email, phone }` 원본. 상세(RCT-016)에서만 그대로 반환 |
| `track` | string | |
| `answers` | array\<map\> | `{ questionId, value?, values? }` |
| `privacyConsent` | map | `{ agreed: true, agreedAt }` — AI 채점 활용 동의 포함 |
| `submittedAt` | timestamp | |
| `deleted` | boolean | 기본 `false` |
| `deletedAt` · `deletedBy` · `deleteReason` | | RCT-033 |
| `currentStage` | string | `DOCUMENT` · `INTERVIEW`. 재채점(RCT-014) 가능 판단에 씀(RCT-020으로 서류를 확정할 때 합격자를 `INTERVIEW`로 바꾸고, 해제하면 결과가 고정되지 않은 합격자를 되돌림). 목록의 `stage`는 이 값이 아니라 `stages.DOCUMENT.result`로 거름 |
| `scoring` | map | 아래 표 |
| `stages` | map | 아래 표 |
| `member` | map \| null | RCT-027 결과 `{ status, userId, registeredAt, reason }`. `CREATED` · `ALREADY_MEMBER` · `INVITATION_FAILED`만 저장하고, 등록하지 못하면 `null` 그대로 둠 |
| `updatedAt` | timestamp | |

- **RCT-005가 만드는 초기값**: `deleted: false`, `currentStage: DOCUMENT`, `stages.*`는 `result: PENDING` · `resultFixed: false` · `mailStatus: NOT_SENT`(`INTERVIEW.interview: null`), `member: null`, `scoring`은 `status: PENDING` · 회차의 `currentCriteriaVersion` · `runId: null` · `attempts: 0` · `requestedAt = submittedAt`. RCT-031은 `requestedAt`이 있어야 멈춘 `PENDING`을 찾습니다.
- 학번 · 이메일은 정규화한 값을 저장합니다. 답변은 폼 문항 순서로, 빈 선택 문항은 저장하지 않습니다.

`scoring` (RCT-014 · 016 · 028 · 031):

| 필드 | 타입 | 설명 |
|---|---|---|
| `status` | string | `PENDING` · `RUNNING` · `DONE` · `FAILED` |
| `criteriaVersion` | number | 이 지원서가 따라야 할 기준 버전. 결과가 다른 버전이면 버림(`SKIPPED_STALE`) |
| `runId` | string \| null | 지금 유효한 채점 실행 번호. RCT-028이 시작할 때 새로 기록하고, 결과는 이 값이 같을 때만 저장(늦게 끝난 이전 실행 결과 버림) |
| `totalScore` | number \| null | 항목 점수의 합. 소수 1자리(0.0~100.0). 목록의 `aiScore` |
| `items` | array\<map\> | `{ itemId, name, level, weight, score, reason }`. `score = level / 5 × weight`, 소수 1자리(항상 0.2 배수) |
| `model` · `promptVersion` · `instructionIgnored` | | AI 응답 그대로 |
| `requestedAt` | timestamp | 채점 대기를 시작한 시각. 제출(RCT-005), AI 일시 실패 복귀(RCT-028), 재등록(RCT-031) 때 갱신. RCT-031이 `PENDING` 5분 초과를 찾을 때 씀 |
| `startedAt` | timestamp | 마지막으로 `RUNNING`이 된 시각(RCT-028 시작). RCT-031이 `RUNNING` 10분 초과를 찾을 때 씀 |
| `scoredAt` | timestamp | 결과 저장 시각 |
| `attempts` | number | 실패한 채점 시도 수. RCT-028 AI 일시 실패와 RCT-031의 `RUNNING` 복구 때 +1, 3회를 넘으면 `FAILED`. `PENDING` 재등록은 세지 않음 |
| `error` | string \| null | 실패 사유 코드. 예: `AI_UNAVAILABLE`(일시 실패로 `attempts` 3 초과), `SCORING_TIMEOUT`(`RUNNING` 복구로 `attempts` 3 초과), `CRITERIA_NOT_FOUND`, `APPLICATION_INVALID` |

상태 전이 (RCT-028 · 031):

```text
PENDING ──(028 시작: runId · startedAt 기록)──▶ RUNNING ──(결과 저장, runId 일치)──▶ DONE
 ▲  │                                            │
 │  │                                            ├──(028 AI 일시 실패, attempts+1)───────▶ PENDING
 │  │                                            ├──(031 startedAt 10분 초과, attempts+1)──▶ PENDING
 │  │                                            └──(AI 422 · attempts 3회 초과)───────────▶ FAILED
 │  └──(031 requestedAt 5분 초과: 다시 등록, attempts 그대로)
 └──────┘
```

- **RCT-014 재채점**은 `scoring`을 새 기준 버전의 `PENDING`으로 되돌리면서 `runId` · `startedAt` · `error` · 이전 결과를 비우고(`items`는 제출 때와 같은 `[]`, `totalScore` · `model` · `promptVersion` · `instructionIgnored` · `scoredAt`은 `null`) `attempts`를 0으로 하고 지원서의 `updatedAt`을 갱신합니다(이전 버전 점수가 새 버전 점수처럼 남지 않게). 현재 버전으로 이미 `PENDING` · `RUNNING`이면 `SCORING_IN_PROGRESS`, 회차 `stages.DOCUMENT.confirmed` · 지원서 `stages.DOCUMENT.resultFixed` · `currentStage = INTERVIEW`이면 `STAGE_CONFIRMED`입니다.
- `RUNNING`을 그대로 다시 넣으면 RCT-028이 "이미 RUNNING"으로 건너뛰므로, 다시 넣을 때는 항상 `PENDING`으로 바꾼다.
- `PENDING`으로 되돌릴 때는 `runId = null`, `requestedAt = 지금`으로 바꾼다. 늦게 끝난 이전 실행의 결과는 `runId`가 달라 버려진다.
- 실패 코드: `attempts`는 두 경우가 함께 쓰는 하나의 값이다. 3을 넘게 만든 것이 RCT-028 일시 실패면 `AI_UNAVAILABLE`, RCT-031의 `RUNNING` 복구면 `SCORING_TIMEOUT`.
- RCT-031은 `criteriaVersion`이 없거나 숫자가 아닌 지원서를 다시 넣지 않고 `FAILED`(`CRITERIA_NOT_FOUND` · `APPLICATION_INVALID`)로 닫는다. 같은 문서가 조회 묶음을 계속 차지하지 않게 하려는 것이다.
- RCT-031은 삭제되지 않은 지원서만, 상태별로 오래된 순 최대 100건씩 처리한다. 남은 건은 다음 실행(10분 뒤)이 처리한다.
- `PENDING` 재등록은 일부러 시도로 세지 않는다. Cloud Tasks 장애가 길어질 때 정상 지원서까지 `FAILED`가 되지 않고, 인프라가 복구되면 다시 처리되게 하려는 것이다.
- 데이터 오류는 재등록을 반복하지 않고 RCT-028 시작 트랜잭션에서 `RUNNING` 전에 `FAILED`로 닫는다(`APPLICATION_INVALID` · `CRITERIA_NOT_FOUND` · `CRITERIA_INVALID` · `FORM_NOT_FOUND` · `FORM_INVALID`). `FAILED`는 RCT-031 조회에서 빠진다.
- 점수는 실수 오차를 피하려고 0.1 단위 정수(`level × weight × 2`)로 계산한 뒤 소수 1자리로 저장한다.

`stages` (RCT-016 · 019 · 021 · 024 · 029):

```text
stages: {
  DOCUMENT:  { result: PENDING|PASS|FAIL, resultFixed: bool, mailStatus: NOT_SENT|SENT|FAILED },
  INTERVIEW: { result: PENDING|PASS|FAIL, resultFixed: bool, mailStatus: NOT_SENT|SENT|FAILED,
               interview: { startAt, endAt, durationMin, location, interviewerIds: [userId] } | null }
}
```

- `interview.location`은 정하지 않았으면 `null`입니다.
- `interview.endAt = startAt + durationMin`을 저장해 두면 겹침 검사(`SLOT_CONFLICT`)가 단순해집니다.
- 목록(RCT-015)의 `result` · `resultFixed` · `mailStatus`는 요청한 `stage`(기본 `DOCUMENT`)의 값입니다. `INTERVIEW` 목록은 `stages.DOCUMENT.result == PASS`인 지원자만 담습니다.

### 3-6. `applications/{aid}/reviews/{userId}` — 검토 메모

문서 ID가 작성자 `userId`라서 "작성자별로 하나, 본인 것만 수정"이 경로로 지켜집니다.

| 필드 | 타입 |
|---|---|
| `reviewerName` | string (작성 당시 이름 복사) |
| `memo` | string |
| `manualScore` | number \| null (0~100) |
| `updatedAt` | timestamp |

### 3-7. `applications/{aid}/history/{autoId}` — 변경 이력

| 필드 | 타입 | 설명 |
|---|---|---|
| `action` | string | `RESULT_CHANGED` · `STAGE_CONFIRMED` · `STAGE_UNLOCKED` · `INTERVIEW_SCHEDULED` · `EMAIL_CHANGED` · `DELETED` · `MEMBER_REGISTERED` · `RESCORE_REQUESTED` 등 |
| `stage` | string \| null | |
| `before` · `after` | string \| null | `EMAIL_CHANGED`는 가린 값(`ho***@dgu.ac.kr`)만 저장 |
| `reason` | string \| null | 확정 해제 · 삭제 사유. `after`가 없으면 RCT-016 응답의 `after`로 보여줌 |
| `actorUserId` · `actorName` | string | |
| `at` | timestamp | |

### 3-8. `mailTemplates/{key}` 와 `versions/{version}` — 메일 템플릿

`key`는 `DOC_PASS` · `DOC_FAIL` · `FINAL_PASS` · `FINAL_FAIL`. 회차와 상관없이 공용입니다(명세 경로에 `rid`가 없음).

| 필드 | 타입 |
|---|---|
| `subject` · `bodyMarkdown` | string |
| `version` | number |
| `updatedAt` · `updatedBy` | |

- 저장(RCT-023)마다 `versions/{version}`에 사본을 남기고 최신본을 갱신합니다.
- 사용 가능 변수 목록(`name`, `major` …)은 코드 상수로 둡니다.
- 한 번도 저장하지 않은 템플릿은 문서가 없습니다. 발송하려면 먼저 저장해야 합니다.
- 메일로 바꿀 때 서식은 `**굵게**`와 `- ` 목록만 적용하고, 변수 값은 글자 그대로 넣습니다. 메일은 일반 글자와 HTML 본문을 함께 담습니다.

### 3-9. `mailJobs/{jobId}` 와 `recipients/{aid}` — 메일 발송

`mailJobs/{jobId}`:

| 필드 | 타입 | 설명 |
|---|---|---|
| `rid` · `stage` | string | `DOCUMENT` · `FINAL` |
| `status` | string | `RUNNING` · `DONE` |
| `attempt` | number | 재발송(RCT-026)마다 +1 |
| `total` | number | |
| `templates` | map | `{ DOC_PASS: { version, subject, bodyMarkdown }, ... }` — 발송 당시 템플릿 고정 |
| `createdAt` · `createdBy` · `finishedAt` | | |

`mailJobs/{jobId}/recipients/{aid}`:

| 필드 | 타입 | 설명 |
|---|---|---|
| `templateKey` | string | |
| `status` | string | `QUEUED` · `SENT` · `FAILED` |
| `error` | string \| null | `INVALID_EMAIL`, `MAIL_AUTH_FAILED` 등 |
| `attempts` · `lastAttemptAt` · `sentAt` | | |

- `sent` · `failed` 수(RCT-025)는 저장하지 않고 `status`별 `count()`로 구합니다. 재발송으로 성공하면 자동으로 옮겨 세어집니다.
- 실패 목록의 `name`은 응답 때 지원서에서 읽습니다(개인정보를 작업 문서에 복사하지 않음).
- 받는 주소는 발송 시점의 지원서 이메일입니다(RCT-026 규칙).
- 메일 발송은 AUTH 담당(B)이 구현하는 공통 Gmail API 발송 기능을 재사용합니다. 모집 결과 메일의 발송 상태와 전형 결과 고정은 RCT에서 관리하며, 회원 초대 상태는 [AUTH 데이터 모델](firestore-data-model.md#3-3-authinvitationstokenhash--google-연결-초대)의 `authInvitations`에서 관리합니다.
- `common.mail.MailSender`에 수신자 · 제목 · 본문을 전달하면 `SENT` · `FAILED` · `UNKNOWN` 결과와 오류 코드를 받습니다. `UNKNOWN`은 Gmail 수락 여부가 불확실한 상태이므로 결과를 고정하거나 자동 재발송하기 전에 모집 담당의 복구 기준을 확인합니다.

## 4. 주요 쓰기 흐름 (트랜잭션 경계)

| API | 한 트랜잭션에서 하는 일 | 트랜잭션 밖 |
|---|---|---|
| RCT-005 제출 | 회차 읽기(접수 가능 · 서류 전형 미확정 · `publishedFormVersion == formVersion`) → 키 2개 확인 → 지원서 + 키 2개 생성 | 채점 작업 등록(Cloud Tasks). 실패해도 RCT-031이 다시 넣음 |
| RCT-010 초안 저장 | 회차 읽기 → 새 폼 버전 `DRAFT` 생성 → 회차 `latestFormVersion` 갱신 | |
| RCT-011 게시 | 회차 · 폼 · 현재 기준 읽기 → 기준이 쓰는 문항 확인 → 폼 버전 `PUBLISHED` → 회차 `publishedFormVersion` 갱신. 이미 게시 중인 버전이면 바꾸지 않음 | |
| RCT-013 기준 저장 | 회차 읽기 → 문항 검사용 폼 읽기 → 새 기준 버전 생성 → 회차 `currentCriteriaVersion` 갱신 | `needsRescore`는 저장 후 집계 |
| RCT-018 검토 메모 | 지원서가 있는지 확인 → 내 `reviews/{userId}` 전체 저장 | |
| RCT-019 일괄 결과 | 회차의 전형 확정 여부 확인 → 지원서(최대 500건) 읽기 → 바꿀 수 있는 건만 결과 갱신 + 이력. 서류 합격을 거두면 면접 결과 · 일정도 비우고 이전 값을 이력에 남김. 한 트랜잭션이라 일부만 저장되지 않음(Firestore 제한은 문서 수가 아니라 요청 크기 10MiB) | `summary` 집계 |
| RCT-020 전형 확정 · 해제 | 회차와 그 전형의 지원서 전부 읽기 → 모집이 끝났는지(서류 확정 때) · 미정이 없는지 확인 → 회차 `stages.{stage}` 갱신 + 지원서마다 이력 + 서류면 합격자의 `currentStage` 갱신. 저장 구조가 깨진 지원서가 있으면 실패 | |
| RCT-027 회원 등록 | AUTH-010 공통 회원 등록 서비스에서 학번 · 정규화한 등록 이메일의 고유 키와 회원을 함께 생성 | 회원 등록 커밋 후 초대 메일 발송. 중복은 `ALREADY_MEMBER`, 회원 등록 성공 후 발송 실패 또는 수락 여부 불명은 `INVITATION_FAILED`로 처리. 초대 결과는 AUTH에서, 지원서의 `member` · 이력과 회차의 `membersRegistered`는 RCT가 한 명마다 따로 기록. 기록 전에 끊기면 다시 요청할 때 기록되고, 초대를 받지 못한 회원은 `INVITATION_FAILED`로 알림. `CREATED`가 아닌 지원자는 요청할 때마다 다시 확인해 갱신 |
| RCT-028 채점 시작 | `PENDING`이면 `RUNNING` + 새 `runId` · `startedAt` 기록. 이미 `RUNNING`이면 건너뜀 | |
| RCT-028 채점 결과 | 지원서를 다시 읽어 `criteriaVersion` · `runId`가 같을 때만 결과 저장. AI 일시 실패면 `PENDING` + `attempts` +1 + `requestedAt` 갱신(3회 초과면 `FAILED`) | AI 호출은 트랜잭션 **밖**(재시도 때 중복 호출 방지) |
| RCT-031 멈춘 채점 | 지원서마다 따로: 여전히 멈춘 상태인지 다시 확인 → `PENDING` + `runId = null` + `requestedAt` 갱신. `RUNNING`에서 되돌리면 `attempts` +1(3회 초과면 `FAILED`) | 커밋 뒤 채점 작업 다시 등록. 등록 실패는 5분 뒤 다시 잡힘 |
| RCT-029 메일 1건 | 수신자 `SENT` + 지원서 `stages.{stage}.mailStatus = SENT` · `resultFixed = true` | Gmail 호출은 트랜잭션 **밖**. 이미 `SENT`면 호출 안 함 |
| RCT-021 면접 일정 | 지원서 읽기(서류 합격 · 면접 결과 미고정) → 면접관이 활성 운영진인지 `users` 확인 → 회차의 다른 면접과 겹침 확인 → `interview` 저장 + 이력 | 회차의 지원서를 트랜잭션에서 읽어 동시 저장도 한쪽만 성공 |
| RCT-030 일일 작업 | 회차마다 따로: 다시 읽어 기간에 맞는 `status` 계산 → 저장. 바꿀 회차만 쓴다 | 하나라도 실패하면 나머지를 저장한 뒤 500 → Scheduler 재시도 |
| RCT-032 이메일 수정 | 새 이메일 키 확인 → 지원서 이메일 + 이전 키 삭제 + 새 키 생성 + 이력(가린 값) | |
| RCT-033 삭제 | 회원 등록 여부 확인 → 지원서 `deleted = true` + 자기 키 2개 삭제 + 이력 | |

## 5. 조회 방식과 인덱스

회차당 지원서는 수백 건 이하로 예상되므로, **목록은 회차 단위로 한 번 읽고 서버 메모리에서 거르고 정렬 · 페이지 나누기**를 합니다.

- 이유 1: `keyword`(이름 · 학과 · 이메일 **부분** 검색)는 Firestore가 지원하지 않습니다.
- 이유 2: `track` · `stage` · `result` · `scoringStatus` × `sort` 조합마다 복합 인덱스가 필요해집니다.
- RCT-015는 `rid` · `deleted`가 같은 지원서를 필요한 필드만(`select`, 답변 · 채점 근거 제외) 읽습니다. 같음 조건만 있고 정렬을 메모리에서 하므로 복합 인덱스가 필요 없습니다.
- 지원자가 수천 건으로 늘면 이 방식을 다시 검토합니다.

`infra/firebase/firestore.indexes.json`의 복합 인덱스:

| 컬렉션 | 필드 | 쓰는 곳 | 상태 |
|---|---|---|---|
| `applications` | `scoring.status` ASC, `deleted` ASC, `scoring.requestedAt` ASC | RCT-031 멈춘 `PENDING` 찾기 | 반영됨 |
| `applications` | `scoring.status` ASC, `deleted` ASC, `scoring.startedAt` ASC | RCT-031 멈춘 `RUNNING` 찾기 | 반영됨 |
| `applications` | `rid` ASC, `deleted` ASC, `scoring.criteriaVersion` ASC | RCT-013 `needsRescore` count | 반영됨 |

- 에뮬레이터는 인덱스를 검사하지 않으므로, 인덱스를 바꾸면 dev · prod에 backend보다 **먼저** 배포한다. 없으면 해당 조회가 500으로 실패한다.

`recruitments`는 문서가 몇 개뿐이라 전부 읽어 메모리에서 고릅니다(RCT-001 현재 회차, RCT-030 일일 작업).

## 6. 다른 담당과 맞출 것

| 상대 | 맞출 내용 |
|---|---|
| AUTH | `users/{userId}`의 `name` · `role`(`ADMIN`/`GENERAL`) · 활성 여부 필드 이름(RCT-021 면접관 검증), 현재 사용자 정보를 얻는 공통 코드, RCT-027에서 재사용하는 AUTH-010 회원 생성 · 초대 서비스와 학번 · 정규화한 등록 이메일 중복 기준. RCT-029는 B 담당 공통 Gmail API 발송 기능을 사용 |
| OPS | 포스터 파일 참조 방식(`posterFileId` vs URL 저장), OPS-011 개인정보 정리 때 지울 필드와 컬렉션(`applications`, `applicationKeys`, `reviews`, `history`, `recipients`) |
| HOM | 모집 기간을 바꾸면 일정도 바뀌는 연결 방식(RCT-008) |
| FE | 관리자 화면의 데이터 계층이 아직 예전 API(`ARC-*`)와 회차 없는 구조를 씀. `rid` 기준으로 맞추기 |

## 7. 미결 사항

1. **중복 키 비밀값 등록**: HMAC-SHA256으로 결정. 배포 환경의 `RECRUIT_KEY_HMAC_SECRET`을 Secret Manager에 등록해야 함.
2. **지원서 원본 개인정보 암호화**: 필드 단위 암호화까지 할지, Firestore 기본 암호화로 충분한지.
3. **검토 메모**: 운영진 1명당 1개로 결정(RCT-018).
4. **메일 템플릿 범위**: 회차 공용(이 초안)인지, 회차별인지.
5. **회원으로 등록한 지원자의 결과 변경**: 막기로 결정(RCT-027). 확정을 해제해도 RCT-019가 `RESULT_FIXED`로 제외함.
6. **이력 보존**: 지원서 삭제(OPS-011) 때 이력도 함께 지울지.
