# 관리자 화면 (/admin)

> 2026-11-01 1단계(기초). 기준: 팀 명세서 v1.2 (화면 P-ACM · ABD · APJ · ACT · AMB · ARC, 기능 F-ACM~F-ARC, API-ACM~API-ARC).
> 만들 때 쓰는 쪽지(부품 사용 예 · 폴더 약속): [`src/features/admin/README.md`](../src/features/admin/README.md).

관리자 화면은 **서버 없이 예시 데이터로만 동작하는 예시 화면**입니다. 공개 사이트(gdgoc-dgu.com/admin)에서도 열리므로 모든 화면에 '예시 화면 · 예시 데이터'가 보입니다.
로그인은 따로 없습니다 (2026-11-18: 기능 명세 F-AUTH-001, 관리자 로그인 F-AUTH-004 는 삭제): 공개 사이트 로그인(`/login`, `src/features/auth`)으로 들어온 **운영진(ADMIN)** 만 관리자 화면을 씁니다.
나중에 서버가 생기면 화면은 그대로 두고 데이터 창구(Repository)만 http 구현으로 바꿉니다.

## 1. 구조

```
src/app/router.tsx            '/admin/*' 하나 → AdminApp (lazy, 공개 사이트 틀 밖)
src/features/admin/
  AdminRoot.tsx               입구: 데이터 → 로그인 상태 → 토스트 · 확인 팝업 → 오류 안내 → 하위 라우트
  routes.tsx                  하위 주소 표 (useRoutes)
  screens.ts                  화면 목록 = 명세 화면 ID · 주소 · 제목 · 기능 · 팝업 · 구역 페이지 이름 (adminPath)
  shell/                      틀: 사이드바(메뉴 · 계정 · 로그아웃 · 예시 표시) · 1024 미만 안내 · 본문 바로가기 · 권한 확인 · 오류 안내
  auth/                       로그인 상태(AdminAuthProvider): 공개 사이트 로그인을 읽어 운영진만 들인다
  dashboard/                  대시보드(P-ACM-03)
  ui/                         관리자 부품 (페이지 머리 · 툴바 · 표 · 팝업 · 토스트 · 폼 · 배지 · 탭 …)
  data/                       타입 · store · seed · Repository(인터페이스 + 예시 구현) · 권한
  boards/ projects/ contents/ users/ recruit/   구역 화면 (2단계)
```

| 주소 | 화면 | 상태 |
|---|---|---|
| `/admin/login` | 예전 관리자 로그인 주소 → 공개 로그인 `/login?next=/admin` 으로 넘김 | 완료 |
| `/admin` | P-ACM-03 대시보드 | 완료 |
| `/admin/boards/teams` · `/community` · `/community/write(?id=)` | P-ABD-01 · 02 · 03 | 완료 (예시 데이터, API-BRD-011~017 모양: 게시글 · 댓글 검색 · 삭제, Community 관리자 글 작성 · 수정) |
| `/admin/projects` · `/projects/write(?id=)` | P-APJ-01 · 02 | 완료 (예시 데이터, API-PRJ-003~009 모양: 공개 여부 거르기 · 줄에서 바로 공개 전환 · 한 개씩 삭제, 이미지 올리기, 상세 설명 · 추가 이미지 5장(순서 바꾸기) · 팀원 · 링크) |
| `/admin/contents` | P-ACT-01 (+ P-ACT-02 팝업) | 완료 (예시 데이터, API-OPS-002~008 모양: 활동 사진 추가 · 순서 · 삭제, 리뷰 등록 · 바뀐 칸만 수정 · 줄에서 공개 전환(삭제 없음), 지금 모집 회차 포스터 교체) |
| `/admin/users` · `/users/history` | P-AMB-01 · 03 (+ P-AMB-02 추가 · 수정, P-AMB-04 연결 해제 팝업) | 완료 (예시 데이터, 새 명세 F-AUTH-003 · 007 · 008 · 009) |
| `/admin/recruit/rounds` · `/form(?rid=)` · `/form/criteria(?rid=)` | P-ARC-11(새) · 01 · 07 (+ P-ARC-10 미리보기) | 완료 (예시 데이터, API-RCT-006~013 모양: 모집 회차 목록 · 만들기 · 수정 · 게시 예약 · 마감 · 다시 열기, 회차마다 지원폼 버전 저장 · 게시, 평가 기준 가중치 합 100) |
| `/admin/recruit/applicants(?rid=)` · `/applicants/:aid` | P-ARC-02 · 03 | 완료 (예시 데이터, API-RCT-014~021 · 032 · 033 모양: 전형 탭 · 결과 거르기 · 일괄 결과 변경 · 전형 확정 / 해제(사유), 상세에서 AI 점수 다시 채점 · 결과 · 면접 일정 · 운영진 검토 · 이메일 수정 · 삭제(사유). 면접 전형 확정 뒤 최종 합격자 사용자 등록(P-ARC-09, API-RCT-027)) |
| `/admin/recruit/templates` | P-ARC-06 (+ P-ARC-04 · 05 결과 메일 팝업은 지원자 목록 · 상세에서) | 완료 (예시 데이터, API-RCT-022~026 · 034 모양: 템플릿 4종 고치기 · 버전, 내 주소로 테스트 메일, 확정한 전형의 미리보기 → 발송 → 진행 상황 · 실패한 사람 다시 보내기) |
| `/admin/boards` · `/admin/recruit` | 메뉴 묶음 주소 → 첫 화면으로 | |
| 그 밖 `/admin/…` | 관리자 틀 안의 '없는 주소' | |

- 로그인하지 않고 `/admin/*` 에 들어오면 공개 로그인(`/login?next=…`)으로 가고, 로그인하면 **원래 가려던 주소**로 돌아갑니다 (F-COM-003 규칙 2).
- 일반 회원(GENERAL)이 들어오면 '운영진만 쓸 수 있는 페이지예요.' 안내 후 홈으로 (F-AUTH-007 예외 1).
- 권한 없는 주소에 직접 들어오면 대시보드로 + 안내 토스트 (F-ACM-003 4).
- 관리자 화면끼리는 페이지 전환(View Transitions) 없이 바로 바뀌고, 주소가 바뀌면 본문(`#admin-main`)으로 초점이 갑니다.
- 들어오는 길은 머리말의 '관리자 페이지' 버튼 하나 (운영진에게만 보임). 꼬리말 관리자 로그인 링크는 없앴습니다 (F-COM-002). 사이드바의 [로그아웃]은 공개 사이트와 함께 로그아웃하고 홈으로, '홈페이지로 이동'은 로그인을 유지한 채 홈으로.
- 관리자 화면에는 `<meta name="robots" content="noindex">` 를 붙입니다.

### 화면 모양

- 시안 E 토큰 · 글꼴 · 버튼(`.btn-primary` · `.btn-secondary` · `.btn-sm`)을 그대로 쓰고, 도구 화면이라 밀도를 높였습니다: 본문 15, 페이지 제목 28, 표 줄 높이 48, 큰 숫자 · 큰 장면 없음.
- 틀: 왼쪽 사이드바 248(옅은 회색 `--field`) + 흰 본문(최대 1360). 지금 메뉴는 흰 판 + 먹색 글자.
- 관리자 전용 값은 `shell/admin.module.css` 의 `.root` 에만: 위험 · 실패 `--adm-danger #C5221F`(장소색 빨강과 다른 어두운 빨강), 주의 `--adm-warn`, 고른 행 `--adm-select`. 장소색(구글 4색)은 관리자 화면에 쓰지 않습니다.
- 상태는 글자 + 모양(`StatusBadge`: 체크 · 엑스 · 세모 · 점선 원 · 자물쇠 · 빼기). 색만으로 말하지 않습니다.
- 데스크톱 전용(명세). 1024 미만이면 사이드바가 위 띠로 접히고(메뉴 버튼) 본문 위에 '관리자 화면은 넓은 화면(1024px 이상)에 맞춰져 있습니다' 안내. 페이지 가로 넘침은 0, 넓은 표는 표 상자 안에서만 넘깁니다.

## 2. 예시 데이터 · 저장 방식

```
화면 ──useQuery/useMutation──▶ repos (AdminRepositories, 구역별 인터페이스)
                                  └─ 예시 구현(mock): 200–400ms 지연 · 복사본 · 권한 · 기록
                                        └─ store (메모리 + sessionStorage, 구역 slice)
                                              └─ seed (구역별 seed.ts, '처음으로' 때 다시 만듦)
```

- **store** (`data/store.ts`): 구역(boards · projects · contents · users · recruit)마다 한 칸. 바뀌면 sessionStorage(`gdgoc-admin-example-data`)에 쓰고 구독자에게 알립니다.
  - 새로고침해도 같은 탭에서는 남고, 탭을 닫으면 처음으로. 다른 탭 · 다른 사람과 나누지 않습니다.
  - 저장소를 못 쓰면(사생활 보호 창 등) 메모리에만 둡니다.
  - 바뀌면 `AdminDataProvider` 가 `['admin']` 쿼리를 모두 다시 부릅니다 → 저장 · 삭제 뒤 목록 · 대시보드가 저절로 새로 그려집니다.
- **'예시 데이터 처음으로'** (사이드바): seed 를 지금 시각 기준으로 다시 만듭니다. 로그인은 유지되고, 계정 상태(관리 유형 · 활성 · Google 연결)도 처음으로 돌아갑니다.
- **seed**: 시각은 '처음 만든 때'에서 거꾸로 셉니다 ('3시간 전' · '최근 24시간'이 언제 열어도 그럴듯하게). 구역 seed 모양을 바꾸면 그 파일의 `*_SEED_VERSION` 을 올립니다 → 탭에 남은 옛 데이터 중 그 구역만 새 seed 로.
  - 공통 seed: 예시 관리자 계정 4개(`data/common/accounts.ts`), 게시판 글 13 · 댓글 10(대시보드용), 프로젝트는 **저장소의 실제 프로젝트**(`src/content/projects.json`, 공개 정보), 메일 템플릿 기본 4종, 지원폼은 고정 질문만(게시본 없음).
  - 이름 규칙: 사람은 `운영진A` · `예시 멤버 01` · `예시 지원자 01`, 학번 `2026000101`(화면에서는 `2026****01`), 이메일 `@example.com`, 글 · 리뷰 · 답변에 '예시'. 테스트(`screens.test.ts`)가 확인합니다.
- **'나' 정하기** (`data/auth/`): 운영진이 공개 로그인으로 들어오면 예시 데이터의 **운영진A** 로 들어갑니다 (`auth/AdminAuthProvider.tsx`). 처리자 기록 · 권한 판단이 예시 데이터 안에서 맞게 돌기 위해서입니다. sessionStorage(`gdgoc-admin-example-session`)에는 사용자 id 만 둡니다. 관리자 API 를 붙이면 서버가 준 사람으로 바꿉니다.
- **서버 일 흉내**: 메일 발송 · 파일 업로드 · AI 채점은 진행 표시 → 결과만. 실제 네트워크 요청은 없습니다. 업로드 그림은 object URL 이라 **새로고침하면 그림만 사라집니다**(기록은 남고 `AdminImage` 가 안내를 보여 줌).
- **실패 흉내**: 기본은 꺼짐. 실패 화면을 보고 싶으면 개발 도구에서 `setMockOptions({ failureRate: 0.3 })` (`data/common/mockContext.ts`).
- 공개 사이트(홈 · 프로젝트 …)는 이 store 를 읽지 않습니다. 관리자 화면에서 바꾼 것은 공개 화면에 나타나지 않습니다 (서로 독립).

### 로그인 (2026-11-18 바뀜)

- 관리자 아이디 · 비밀번호 로그인, 임시 비밀번호 변경 팝업(P-ACM-04), 실패 횟수 제한 · 잠김은 기능 명세에서 삭제되어(F-AUTH-004 ~ 006) 화면에서 없앴습니다.
- 예시 화면의 공개 로그인은 [예시 운영진으로 로그인] (= 운영진A) · [예시 회원으로 로그인] 두 버튼입니다. 회원으로 들어오면 관리자 화면에 못 들어오는 것을 볼 수 있습니다.
- 사용자 관리도 새 명세로 바꿨습니다 (2026-12-12): 관리 유형은 운영진(ADMIN) · 일반 회원(GENERAL) 둘, PIN · 잠금 · 관리자 아이디 · 임시 비밀번호는 없앴습니다. 자세한 것은 아래 '사용자 관리'.

### 사용자 관리 (P-AMB-01 · 02 · 03 · 04, 2026-12-12 새 명세)

- 명세: F-AUTH-003(초대 링크) · 007(관리 유형) · 008(사용자 관리) · 009(변경 이력), API-AUTH-006~013 (`docs/api/openapi.yaml`). 저장소 메서드가 API 와 한 줄씩 맞습니다 (`data/users/repository.ts`).
- 목록: 관리 유형 탭(전체 · 운영진 · 일반 회원, 인원 수) · 검색(이름 · 학번 · 이메일 · Google 이메일) · 20명씩. 학번은 가려서, 수정 팝업에서만 전체.
- 사용자 추가: 활성 · Google 연결 대기로 만들고 초대 메일(72시간 · 1회용 링크)을 보냅니다. 메일이 실패해도 등록은 그대로이고 [초대 메일 재발송]으로 다시 보냅니다. 같은 학번은 409 '이미 등록된 학번이에요.'
- 행마다: [수정] · 연결 대기면 [초대 메일 재발송](같은 사용자 1분 간격, 이전 링크 무효) · 연결됨이면 [연결 해제](로그인 해제 + 연결 대기 + 새 초대 메일).
- 선택 비활성화 · 재활성화: 하나라도 안 되면 전체를 처리하지 않습니다. 자기 자신 비활성화와 활성 운영진 0명이 되는 변경(비활성화 · 일반 회원으로 바꾸기)은 막습니다 ('활성 운영진이 최소 1명 있어야 해요.').
- 관리 유형을 바꾸거나 비활성화하면 그 사람의 로그인이 해제됩니다. 예시 데이터에서는 관리자 화면의 '나'가 일반 회원 · 비활성이 되면 다음 확인 때 관리자 화면에서 나가는 것으로 흉내 냅니다.
- 변경 이력: 종류 10가지(API-AUTH-013 type) · 기간(기본 최근 30일) · 검색 · 20건씩 최신순. 내용에는 이름 · 이메일 같은 개인정보 값을 넣지 않습니다. 개인정보가 삭제된 회원은 '삭제된 회원'.
- 예시 메일: 주소의 @ 앞이 `bounce` 로 시작하면 발송 실패 (예: `bounce09@example.com`).
- 명세 API 에 없고 화면이 쓰는 값: 목록 응답의 `counts`(탭 인원) · `activeAdmins` · `pendingLinks`. 서버에 붙일 때 더해 달라고 하거나 다른 요청으로 대신합니다 (`data/users/types.ts`).

### 게시판 관리 (P-ABD-01 · 02 · 03, 2026-12-13 API-BRD-011~017 모양으로)

- 저장소 메서드 = API 하나씩: 게시글 목록(011) · 삭제(013) · 댓글 목록(012, 검색 내용 · 작성자) · 삭제(014) · 관리자 글 작성(015) · 조회(016) · 수정(017). 페이지는 화면에서 1부터 (API 는 0부터).
- 관리자 목록은 최신순입니다. 공지 고정은 공개 Community 목록(API-BRD-001 pinned)에서만 합니다.
- Community 관리자 글(음영)에는 [수정]: 작성 화면을 `?id=` 로 열어 저장된 값을 채우고, 저장하면 '수정됨' + 수정한 계정 · 시각을 내부 기록으로 남깁니다. 회원 글은 지우기만 합니다 (수정 403).
- 길이 · 첨부: 제목 300byte · 내용 3000byte, 첨부 2개 (공개 게시판과 같음).
- 백엔드에 요청할 것: 조회(016) 응답에 `content` 가 없습니다. 수정 화면에 내용을 채우려면 필요합니다.

### 대시보드 (P-ACM-03)

API-OPS-009 한 번으로 불러옵니다 (2026-12-14).

- 운영 지표: 오늘 방문자 · 이번 주 방문자(KST, 중복 제외, 서버가 API-OPS-010 방문 기록으로 집계), 새로운 게시글 · 새로운 댓글(최근 24시간, Teams · Community 합계). 예시 데이터에는 방문 기록이 없어 방문자는 '–' · '서버 연결 후 표시'.
- 최근 게시글 · 댓글 5개: 게시판 구역 store 를 그대로 읽습니다 (게시판 관리에서 지우면 바로 빠짐). 댓글은 API 대로 게시판 + 내용만(작성자 · 글 제목 없음). 누르면 그 게시판 관리로 (`?post=` · `?comment=`). [전체 보기] → Teams 게시판 관리.
- 다가오는 일정 4개 (F-HOM-004 기준): 실제 일정 `src/content/events.json`(휴회 제외) + 관리자가 쓴 Community 세션 · 행사 글의 기간 + 게시한 지원폼의 지원 마감. [캘린더 보기] → 홈 `#now`.

## 3. 나중에 API 붙이는 법

1. `data/<구역>/repository.ts` 의 인터페이스가 명세 API 와 한 줄씩 맞습니다 (주석에 API ID · 주소). 같은 모양으로 `data/<구역>/httpRepository.ts` 를 만듭니다.
   - `fetch('/api/admin/…', { credentials: 'include' })` → 응답을 화면 모양으로 바꿈(공개 사이트 `data/http/adapters.ts` 처럼 한 줄씩 읽기)
   - 상태 코드 → `AdminRepoError`: 400 `VALIDATION`(fields) · 401 `UNAUTHORIZED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 409 `CONFLICT` · 423 `LOCKED` · 429 `RATE_LIMITED` · 502 `MAIL_FAILED`
2. `data/repositories.ts` 에 `createHttpAdminRepositories(base)` 를 만들고, `data/AdminDataProvider.tsx` 에서 `import.meta.env.VITE_DATA_SOURCE === 'http'` 이면 그것을 씁니다 (공개 사이트 `RepositoryProvider` 와 같은 방식).
3. http 에서는 store 변경 알림이 없으니 mutation 의 `onSuccess` 에서 `queryClient.invalidateQueries({ queryKey: adminKeys.section('<구역>') })`.
4. '예시 화면 · 예시 데이터' 표시 · 예시 계정 버튼 · '처음으로'는 http 일 때 숨깁니다 (`SampleData`, `LoginPage`).
5. 권한은 서버가 최종 판단합니다. 화면의 `permissions.ts` 는 버튼 · 메뉴를 미리 막는 용도로 그대로 둡니다.

**지금 붙인 구역: 모집** (`VITE_ADMIN_RECRUIT=live`, 2026-12-22)

- `data/recruit/httpRepository.ts`: 서버에 있는 API 만 부릅니다 (회차 006~008 · 지원폼 009~011 · 평가 기준 012 · 013 · 재채점 014). 나머지(지원서 · 결과 메일 · 합격자 등록)는 `NOT_READY`.
- 인증은 쿠키가 아니라 공개 사이트 로그인의 access token(`Authorization: Bearer`, `useAuth().getAccessToken`)입니다. 운영진으로 Google 로그인해야 합니다.
- `AdminDataProvider` 가 예시 저장소 묶음에서 `recruit` 만 바꿔 끼웁니다. 저장 · 변경이 성공하면 저장소가 `adminKeys.section('recruit')` 쿼리를 다시 부릅니다 (위 3번을 화면마다 하지 않게).
- 서버 응답에 없는 화면용 값은 저장소가 채웁니다: 009 · 012 의 404(아직 저장 전) → 빈 폼 · 빈 기준(version 0), 회차의 `closedManually` 는 `applyState`, `created` · `updated` 는 null. 006 목록에는 `tracks` · `noticeMarkdown` 이 없어 008 로 받은 값을 쓰고, 없으면 빈 값입니다 (서버에 006 응답 추가 요청 필요). 그동안 회차 수정 창은 비어 보이는 이유를 알리고, 건드리지 않은 파트 · 안내문은 보내지 않습니다 (`roundDetailsHidden`).
- 사이드바 예시 안내는 '모집은 실제 서버'로 바뀝니다 (`SampleData`): 예시인 줄 알고 실제 모집을 바꾸지 않게.

## 4. 구역 폴더 약속 (2단계)

| 담당 | 화면 폴더 | 데이터 폴더 |
|---|---|---|
| 게시판 · 프로젝트 · 콘텐츠 | `boards/` `projects/` `contents/` | `data/boards/` `data/projects/` `data/contents/` |
| 사용자 | `users/` | `data/users/` |
| 모집 | `recruit/` | `data/recruit/` |

- `<구역>/index.ts` 는 `screens.ts` 의 `page` 이름으로 페이지 컴포넌트를 내보냅니다 (`routes.tsx` 가 연결, 타입이 이름을 확인).
- 데이터 폴더의 파일 이름 · 내보내는 이름(`create<구역>Seed` · `<구역>_SEED_VERSION` · `<구역>Repository` · `createMock<구역>Repository`)은 유지합니다 (`data/seed.ts` · `data/repositories.ts` 가 모읍니다).
- 다른 구역이 읽는 필드는 이름을 유지합니다: 게시판 글 · 댓글의 기본 필드(대시보드), `UserCore`(인증 · 권한), `recruit.rounds[].recruitment`(대시보드 지원 마감 · 콘텐츠 포스터 회차).
- 공통(`ui/` · `shell/` · `auth/` · `data/common/` · `data/*.ts` · `screens.ts` · `routes.tsx`)은 고치지 않고, 바랄 점은 자기 폴더 `NOTES.md` 에.

## 5. 권한 표 (운영진 / 일반 회원)

관리 유형은 운영진(ADMIN) · 일반 회원(GENERAL) 둘입니다 (F-AUTH-007, 2026-11 회의에서 예전 Lead · Core 를 '운영진' 하나로 합침). 일반 회원은 관리자 화면에 들어오지 못합니다. 운영진끼리는 권한 차이가 없고, 막히는 것은 상태 규칙뿐입니다. 규칙은 `data/permissions.ts` 한 곳에 함수로 있고(테스트 `permissions.test.ts` · `users/users.test.ts`), 화면은 버튼을 막고 예시 저장소는 같은 함수로 한 번 더 막습니다.

| 행동 | 명세 | 운영진 | 일반 회원 | 함수 |
|---|---|---|---|---|
| 관리자 화면 쓰기 | F-AUTH-007 | 가능 | 불가 (홈으로) | `canUseAdmin` |
| 메뉴(구역) 보기 · 주소 접근 | F-ACM-003 | 모두 | — | `AREA_ACCESS` · `canAccessPath` · `shell/menu.ts visibleMenu` |
| 사용자 추가 · 수정 | F-AUTH-008 | 가능 | 불가 | — |
| 관리 유형 변경 | F-AUTH-007 5 | 활성 운영진 0명이 되는 변경 제외 | 불가 | `canChangeRole` |
| 사용자 비활성화 · 재활성화 | F-AUTH-007 4 · 5 | 자기 자신 · 마지막 활성 운영진 비활성화 제외 | 불가 | `canDeactivateUser` · `canReactivateUser` |
| 초대 메일 재발송 · Google 연결 해제 | F-AUTH-003 | 가능 (재발송은 활성 · 연결 대기만, 1분 간격) | 불가 | `canResendInvitation` · `canUnlinkGoogle` |
| 전형 확정 해제 (사유 필수) | API-RCT-020 | 가능 | 불가 | — |
| 그 밖 (게시글 · 댓글 삭제, 관리자 글쓰기, 프로젝트 · 콘텐츠, 지원폼 · 평가 기준, 결과 처리 · 메일 · 면접 일정 · 합격자 등록) | | 가능 | 불가 | — |

구역마다 들어갈 관리 유형을 나누게 되면 `AREA_ACCESS` 한 줄만 바꾸면 사이드바에서 사라지고 주소 접근도 막힙니다.

## 6. 번들 (공개 사이트를 무겁게 하지 않기)

- 관리자 코드는 `AdminRoot-*.js` · `AdminRoot-*.css` **한 덩어리**로, `/admin` 에 들어갈 때만 받습니다 (미리 받지 않음).
- 2026-11-01 기준 공개 페이지 첫 JS: `index` 355.7KB + 공통 178.1KB = 533.7KB (기초 작업 전 533.8KB). 관리자 덩어리 86KB(gzip 27KB) · CSS 26KB.
- 공개 페이지와 같이 받는 공통 파일에는 react-router 가 통째로 들어 있습니다. 공개 사이트가 쓰지 않는 react-router 부품(`Routes` · `Route` · `Navigate` · `Form` · `useBlocker` …)을 관리자에서 쓰면 그만큼 **공개 페이지 첫 JS 가 커집니다**. 그래서 하위 라우트는 `useRoutes`, 이동은 `useNavigate` · `shell/Redirect` 를 씁니다.
- 구역별로 파일을 나누지 않은 것도 같은 이유입니다 (나누면 공통 파일이 더 잘게 쪼개졌습니다). 바꿀 때는 `npx vite build` 결과에서 `index-*.js` 와 그 옆 공통 파일 크기를 확인합니다.

## 7. 확인

- `npx tsc -b` · `npx oxlint --deny-warnings` · `npx vitest run` · `npx vite build`
- 관리자 테스트: `src/features/admin/**/*.test.ts` (store · 권한 · 로그인 규칙 · 대시보드 · 예시 저장소 · 표기 · 화면 목록 · 예시 이름 규칙)
- 화면: 1440 · 1024 · 390 에서 axe 위반 0, 페이지 가로 넘침 0. 키보드만으로 로그인 → 메뉴 → 팝업(Esc · 초점 복귀)까지.
