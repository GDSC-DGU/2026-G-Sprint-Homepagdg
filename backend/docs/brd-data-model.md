# BRD 데이터 모델 (게시판)

> 상태: API-BRD-001 ~ 005 · 007 · 008 · 011 ~ 017 구현에 맞춤. 첨부(009 · 010)는 구현할 때 이 문서에 더합니다.
> 기준: [API 명세](../../docs/api/openapi.yaml)의 BRD. 공통 규칙(시각 · ID · 삭제)은 [Firestore 데이터 모델](firestore-data-model.md)을 따릅니다.

## 1. 한눈에 보기

| 컬렉션 | 문서 하나 = | 쓰는 API |
|---|---|---|
| `posts` | 게시글 1개. 팀원 찾기(`TEAMS`)와 소식(`COMMUNITY`)이 함께 씀 | BRD-001 ~ 005, 008 · 014(댓글 수), 011 ~ 013, 015 ~ 017 |
| `postComments` | 댓글 1개 | BRD-007 · 008 · 012 · 014 |

## 2. `posts/{postId}`

ID는 `post_` + 소문자 · 숫자 12자리.

| 필드 | 타입 | 설명 |
|---|---|---|
| `board` | string | `TEAMS` · `COMMUNITY`. 등록 후 바꾸지 않음 |
| `category` | string | TEAMS: `PROJECT` · `STUDY` · `GROUP`(소모임) · `CONTEST`(공모전) · `ETC`. COMMUNITY: `NOTICE` · `SESSION` · `EVENT` · `INFO`(정보 공유) · `ETC` |
| `title` · `content` | string | 앞뒤 빈칸을 뗀 일반 텍스트. UTF-8 300byte · 3000byte 이하 |
| `startDate` · `endDate` | string \| null | `YYYY-MM-DD`(한국 날짜). TEAMS는 모집 기간, COMMUNITY는 운영진이 쓴 `SESSION` · `EVENT`의 기간. 그 밖에는 `null` |
| `parts` | array\<string\> | 구하는 파트 `FRONTEND` · `BACKEND` · `AI` · `DESIGN`. 비면 모든 파트 |
| `headcount` | number \| null | 모집 인원 1 ~ 20. 정하지 않았으면 `null` |
| `contactUrl` | string \| null | 연락 링크. http(s) 주소만 |
| `closedByAuthor` | boolean | 작성자가 종료일 전에 직접 마감했는지 |
| `authorId` · `authorName` | string | 작성한 회원과 **작성할 때의 이름**. 운영진 글은 `authorName`이 `운영진` |
| `byAdmin` | boolean | 관리자 페이지에서 쓴 글인지 |
| `createdByName` · `updatedByName` | string \| null | 운영진 글을 게시한 사람과 마지막으로 고친 사람의 그때 이름. 관리자 화면에서만 보임. 회원 글은 `null` |
| `viewCount` · `commentCount` | number | `increment`로만 올립니다. 수정이 덮어쓰지 않습니다 |
| `edited` | boolean | 내용을 고친 적이 있는지(`isEdited`). 모집 상태만 바꾼 것은 세지 않음 |
| `createdAt` · `updatedAt` · `updatedBy` | | 등록 시각 · 마지막 변경 시각과 변경한 회원의 `userId` |
| `deleted` · `deletedAt` · `deletedBy` | | soft delete. 되돌리는 API는 없음 |

- **모집 상태는 저장하지 않습니다.** 볼 때마다 `closedByAuthor`이거나 `endDate`가 오늘(KST)보다 앞이면 `CLOSED`로 정합니다. 그래서 0시에 상태를 바꿔 저장하는 작업(API-BRD-006)과 스케줄러가 필요 없습니다.
- 저절로 마감된 글(`closedByAuthor: false`)은 종료일을 오늘 이후로 늘리면 다시 모집 중이 됩니다. 직접 마감한 글은 작성자가 다시 열어야 합니다.
- 수정 · 삭제는 트랜잭션에서 작성자와 삭제 여부를 확인한 뒤 저장합니다. 바뀐 것이 없으면 저장하지 않습니다.
- 운영진 글은 회원용 API(BRD-004 · 005)로 고치거나 지울 수 없고, 회원 글은 운영진이 삭제만 합니다(BRD-013).
- `SESSION` · `EVENT`의 일정은 따로 저장하지 않습니다. 일정(HOM) API가 생기면 이 컬렉션의 제목과 기간을 읽습니다.

## 3. `postComments/{commentId}`

ID는 `cmt_` + 소문자 · 숫자 12자리.

| 필드 | 타입 | 설명 |
|---|---|---|
| `postId` · `board` | string | 달린 글과 그 글의 게시판 |
| `content` | string | 앞뒤 빈칸을 뗀 일반 텍스트. UTF-8 500byte 이하 |
| `authorId` · `authorName` | string | 작성한 회원과 작성할 때의 이름 |
| `createdAt` | timestamp | |
| `deleted` · `deletedAt` · `deletedBy` | | 관리자 삭제(BRD-014)에서 씀 |

- 관리자 화면이 게시판의 댓글을 글과 상관없이 모아 보므로(BRD-012) 글 아래 하위 컬렉션이 아니라 **최상위 컬렉션**에 둡니다.
- 관리자 삭제(BRD-014)는 댓글을 삭제 상태로 바꾸는 것과 글의 `commentCount`를 줄이는 것이 한 트랜잭션입니다. 한 번에 100개까지입니다(글 삭제 BRD-013도 같음).
- 댓글 저장과 글의 `commentCount` + 1은 한 트랜잭션입니다. 그 사이 글이 삭제되면 저장하지 않습니다.
- 글을 삭제해도 댓글 문서는 바꾸지 않습니다. 댓글은 글을 거쳐서만 읽으므로 함께 보이지 않게 됩니다. BRD-012는 삭제된 글의 댓글을 뺍니다.

## 4. 조회 방식과 색인

- 목록(BRD-001)은 게시판의 삭제되지 않은 글을 **모두 읽어** 서버에서 거르고 정렬합니다. Firestore에 부분 문자열 검색이 없고 동아리 게시판은 많아야 수백 건이라, 프로젝트 목록(PRJ-001)과 같은 방식입니다.
- 관리자 목록(BRD-011 · 012)도 같은 방식입니다. 댓글 목록은 글 제목을 함께 보이려고 그 게시판의 글도 읽습니다.
- 쿼리는 같음 조건만 씁니다(`board` + `deleted`, `postId` + `deleted`). 복합 색인이 필요 없습니다.
- 글이 수천 건으로 늘면 검색어가 없는 조회를 `createdAt` 정렬 쿼리와 `count()`로 바꾸고 색인을 추가합니다.

## 5. 다른 담당과 맞출 것

| 상대 | 맞출 내용 |
|---|---|
| B(인증 · 회원) | 작성자는 `users` 문서 ID로 연결합니다. 개인정보 삭제(OPS-011) 뒤 글과 댓글의 `authorName`에 무엇을 보일지 |
| B(운영) | OPS-009는 `posts` · `postComments`의 `board` · `title` · `authorName` · `createdAt`을 씁니다. 삭제된 글의 댓글은 뺍니다 |
| FE | 목록의 `counts`로 '전체 N개, 모집 중 M개'를 보입니다. 토큰이 만료돼도 글 읽기는 `isMine: false`로 성공합니다 |
