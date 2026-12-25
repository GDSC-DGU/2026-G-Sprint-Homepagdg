# GDGoC DGU 홈페이지 프론트엔드

Google Developer Groups on Campus Dongguk University 홈페이지의 프론트엔드입니다 (Vite + React + TypeScript).
팀 레포 [GDGoC-DGU-Homepage](https://github.com/GDSC-DGU/GDGoC-DGU-Homepage)의 `frontend/` 폴더이고, 2026-11 에 개인 레포(monggu03/gdghomepage)에서 커밋 기록째 옮겨 왔습니다.
폴더 구조와 패턴은 프론트 파트(이도윤 · 박정은)가 정합니다.

- 메뉴: 소개 · 아카이브 · 지원하기 · 팀원 찾기 (`src/config/menu.ts`). 주소는 영어 그대로 (/about, /archive …)
- 디자인: [docs/DESIGN.md](docs/DESIGN.md). 흰 바탕에 큰 사진과 큰 글자, 주황은 주 버튼과 고른 것에만
- 말 · 작업 순서: [docs/GLOSSARY.md](docs/GLOSSARY.md) · [docs/WORKFLOW.md](docs/WORKFLOW.md)
- 내용: 지어낸 숫자 · 후기 · 사진 없이 **실제 기록**만 씁니다 (gdg.community.dev 행사, GitHub GDSC-DGU 프로젝트, 4기 일정). [docs/CONTENT.md](docs/CONTENT.md)
- 문구: 되도록 한글. 이름(GDGoC DGU, G-Sprint, 행사 정식 명칭)과 기술 이름만 영어

## 실행

Node.js 20.19 이상이 필요합니다. 아래 명령은 레포 맨 위가 아니라 **`frontend` 폴더 안에서** 실행합니다 (`cd frontend`).

```bash
npm install
npm run dev          # http://localhost:5173  (/api 는 localhost:8080 으로 넘김)
npm test             # 순수 로직 · 내용 검사 · 서버 응답 변환 테스트 (vitest)
npm run lint         # oxlint
npm run build        # 타입 검사 + 배포용 빌드 (dist/)
npm run sync:events  # gdg.community.dev 행사 목록을 src/content/events.json 에 반영 (운영진이 직접 실행)
```

## 화면

| 주소 | 내용 |
|---|---|
| `/` | 홈: 첫 화면(이름, 한 문장, 버튼 하나, 활동 사진) → 하는 일(활동을 고르면 그림이 바뀜) → 만든 서비스 → 다가오는 일정 → 마지막 권유. 로그인한 회원에게는 버튼이 '팀원 찾기'로 바뀐다. 문구와 사진은 `content/home.ts` |
| `/archive` | 아카이브 (예전 `/projects`, 그 주소는 여기로 옮김): 숫자 제목 → 프로젝트(기수별 카드) · 세미나(`?view=seminars`, 기수와 검색) → 지금 기수의 G-Sprint 단계 |
| `/archive/<id>` | 프로젝트 상세: 이름과 한 문장, 표지, 설명, 바깥 링크, 만든 사람과 기술, 같은 기수의 다른 프로젝트 |
| `/about` | 소개 (예전 `/community`, 그 주소는 여기로 옮김): 한 문장과 큰 사진 → 지금 기수(팀 수와 사람 수)와 일정(다가오는 것, 지난 것) → 숫자 셋과 지난 기수 → 마지막 권유 |
| `/recruits` | 지원하기: 첫 화면(검정 + 주황 빛, 제목, 모집 상태 한 줄, 버튼 하나, 활동 사진) → 지원 안내 → 인재상(자유, 열정, 끈기) → 파트와 지난 프로젝트 → 활동 여섯 가지 → 멤버 후기 → 모집 과정(모집 전에는 지난 모집 일정) → 자주 묻는 질문 → 마지막 권유. 문구와 버튼은 모집 상태(일정 미정, 시작 전, 모집 중, 마감하는 날, 마감한 뒤)에 따라 바뀐다(`pages/recruits/status.ts`). 모집 중에는 폰 아래 고정 줄과 다른 화면 맨 위 한 줄 안내(`layout/RecruitStrip`)가 나온다. 개발 화면(`npm run dev`, PR 미리보기)에서는 왼쪽 아래 '개발' 상자로 상태를 바꿔 본다 |
| `/recruits/apply` | 지원서: API 명세(`docs/api/openapi.yaml`) RCT-001 · 002 · 003 · 005 그대로. 세 단계(기본 정보와 파트 → 질문 → 확인, 동의, 제출)로 나누고, 다음으로 넘어갈 때 그 단계만 검사한다. 쓰던 답은 이 브라우저에 저장하고(`apply/useApplyDraft.ts`) 다시 들어오면 쓰던 단계부터 연다. 쓰다가 나가면 한 번 묻고, 카카오톡 같은 앱 안에서 열면 브라우저로 여는 방법을 알려 준다. 문구는 `content/apply.ts`, 규칙은 `apply/data/rules.ts`. API 를 켜기 전(`VITE_APPLY_FORM`)에는 예시 지원서 |
| `/teams` | 팀원 찾기 목록: 분류 칩, 검색(치는 대로), 모집 중만 보기, 파트, 정렬 → '마감 임박'과 '최신 글' → 쪽 번호. 고른 것은 모두 주소에 남아 뒤로 오면 그대로다. `VITE_TEAMS=live` 를 켜기 전에는 예시 글이고(탭 메모리, 새로고침하면 처음으로), 화면마다 '예시 화면입니다'가 붙는다(`teams/data/teamsRepo.ts` 의 `TEAMS_SAMPLE`) |
| `/teams/<id>` | 모집 글: 모집 조건, 본문, 첨부, 할 일 하나(남의 글은 연락하기, 내 글은 모집 마감하기 · 다시 모집하기), 댓글, 이전 · 다음 글, 모집 중인 다른 글. 수정 · 삭제 · 마감은 로그인한 작성자에게만 보인다 (F-AUTH-002) |
| `/teams/write` · `/teams/<id>/edit` | 모집 글 쓰기 · 수정. 로그인한 회원만(로그인 전에 오면 로그인했다가 돌아옴, F-BRD-003). 길이는 제목 100자 · 내용 1,000자 · 댓글 160자로, API 명세의 바이트 제한(300 · 3000 · 500)을 늘 지키는 값이다. 첨부 2개. 쓰다가 나가면 한 번 묻는다. 문구는 `content/teams.ts` |
| `/news` | 소식: 가장 가까운 일정 하나 → 분류 칩(`?cat=`) → 공지, 다가오는 세션과 행사, 다른 소식, 지난 세션과 행사(달마다). 운영진이 관리자 페이지에서 쓴 글이다. 묶는 규칙은 `news/data/rules.ts`, 문구는 `content/news.ts`. 예시 글이 없어 `VITE_TEAMS=live` 를 켠 빌드에만 있다(그 전에는 404 이고 꼬리말, 검색, 404 목록에도 나오지 않는다. `config/site.ts` 의 `NEWS_LIVE`) |
| `/news/<id>` | 소식 글: 분류, 제목, 게시일, 일시, 본문(https:// 주소는 링크), 첨부, 다음 소식과 이전 소식. 조각은 팀원 찾기와 같이 쓴다(`teams/PostBody` · `Files` · `parts`) |
| `/search?q=…` | 검색: 추천 검색어와 바로 가기, 종류별 결과(페이지, 프로젝트, 세미나, 행사, 자주 묻는 질문). 머리말 돋보기나 `⌘K` / `Ctrl+K` 로 온다. 문구와 추천 검색어는 `content/search.ts`, 같은 뜻 낱말은 `services/search/synonyms.ts` |
| `/login` | 로그인 (P-COM-010): 회원 · 운영진 모두 Google 계정. `?next=` 로 보던 페이지로 돌아간다. 상황에 따라 제목과 안내가 바뀐다(`auth/session.ts` 의 `loginView`): 1시간이 지남, 연결 안 된 계정, 비활성화된 계정, 새 탭에서 로그인함, 앱 안 브라우저. 문구는 `content/login.ts`. 로그인 방식이 example(`VITE_AUTH`, 없으면 `VITE_DATA_SOURCE` 를 따름)이면 예시 운영진 · 예시 회원 버튼. 개발 화면에서는 왼쪽 아래 '개발' 상자로 상황을 바꿔 본다 |
| `/invite#invitationToken=…` | 초대 링크로 Google 계정 연결 (P-COM-006 · 007, F-AUTH-003): 초대 메일의 링크로만 들어온다. 링크 확인(API-AUTH-004) → 이름과 가려진 학번 → Google 계정 고르기 → 연결하고 로그인(API-AUTH-005). 토큰은 메모리에만 두고 주소창에서 바로 지운다(앱 안 브라우저 제외). 두 API 는 백엔드가 만드는 중이고, 예시 로그인에서는 `/invite#invitationToken=example` 로 볼 수 있다. 문구는 `content/invite.ts`, 상황 계산은 `auth/invite.ts` |
| `/privacy` | 개인정보 처리방침 (P-COM-008): 시행일 · 목차 · 조항(`/privacy#ai` 처럼 조항으로 바로 갈 수 있음). 꼬리말 · 로그인 화면 · 지원서 동의란에서 링크하고, Google 로그인 동의 화면에 이 주소를 등록함. 내용은 `src/content/privacy.ts` |
| `/admin` | 관리자 화면 (예시 데이터). 운영진(ADMIN)만, 머리말의 '관리자 페이지' 버튼으로 (docs/ADMIN.md) |
| 그 밖의 주소 | 404 (`features/pages/NotFoundPage.tsx`): 홈으로 가기와 메뉴에 있는 페이지 목록. 화면을 그리거나 받다가 오류가 나면 `ErrorPage.tsx`: 새로 고침 · 홈 · 이메일, 인터넷이 끊겼으면 연결되는 대로 스스로 다시 연다. 문구는 `content/errors.ts` |

공개 페이지는 모두 옅은 회색 꼬리말(링크 한 줄, 주소 한 줄)로 끝납니다. 홈, 소개, 지원하기는 그 앞에 마지막 권유를 둡니다(소개와 지원하기는 `features/common/PageEnd.tsx`).

- 로그인: 머리말 오른쪽 [로그인]. 로그인은 1시간 유지(연장 없음), 55분에 화면 아래에서 예고, 글을 쓰는 중에 끝나면 '다시 로그인해 주세요' 팝업(쓰던 내용은 그대로, 새 탭에서 로그인하면 이어서 저장. 문구는 `content/session.ts`), access token 은 메모리에만 두고 새로고침하면 refresh token 쿠키로 되찾습니다 (`src/features/auth`, F-AUTH-001).

## 폴더 구조

```
src/
  app/           주소와 페이지 연결 (홈 말고는 들어갈 때 받는다) · 페이지 전환
  content/       실제 기록 JSON (행사 · 프로젝트 · 기수 · FAQ · 챕터 · 모집) + 검사(validate.ts) + 화면별 문구(home.ts, recruits.ts …) + 멤버 회고(story.ts)
  config/        사이트 설정. 메뉴 이름과 주소, 링크, G-Sprint 단계
  domain/        데이터 모양 (types.ts)
  data/          데이터 창구(Repository) + 서버 데이터 훅(queries.ts, TanStack Query)
    snapshot/    기본 구현: src/content JSON 을 읽는다
    http/        Spring Boot 구현 + 응답 변환(adapters.ts) + 테스트
    mock/        테스트용 예시 데이터
  services/      검색 (키워드 + 같은 뜻 낱말. 나중에 서버 → Gemini 로 교체 가능)
  lib/           화면과 상관없는 계산 (날짜, 일정, 글자 다듬기). 테스트 있음
  hooks/         여러 곳에서 쓰는 훅
  styles/        디자인 토큰(tokens.css) · 전역 class(global.css: 구역 · 버튼 · 링크)
  features/
    common/      공통 부품: 마지막 권유 · 칩 · 사진 · 팝업 · 안내 화면. 무엇이 있는지는 README.md
    home/        홈 구역들 · 다가오는 일정 계산
    layout/      머리말 · 꼬리말 · 폰 메뉴
    form/        입력 화면이 같이 쓰는 조각 (입력칸 · 선택지 · 고르는 칸 · 나가기 전 확인): 지원서, 모집 글 쓰기
    search/      검색 화면
    teams/       팀원 찾기 (목록 · 글 · 글쓰기)
    news/        소식 (목록 · 글)
    auth/        로그인 화면 · 로그인 상태 · 알림
    apply/       지원서 (세 단계 · 제출 완료)
    admin/       관리자 화면 (docs/ADMIN.md)
    pages/       소개 · 아카이브 · 지원하기 · 개인정보 처리방침 · 404 · 오류 페이지
      archive/   프로젝트 목록 · 세미나 목록 · 지금 기수의 G-Sprint 단계
      projects/  프로젝트 카드 · 상세 화면 · 기수 묶음
      community/ 소개의 구역 (지금 기수와 일정 · 지난 기수)
      recruits/  지원하기 구역들 · 모집 상태별 문구(status.ts) · 예시 상태(view.ts) · 질문 묶음(faqGroups.ts)
public/project-images/   프로젝트 표지 · 화면 (팀 저장소 그림을 줄인 것)
scripts/sync-events.mjs   행사 목록 갱신
scripts/route-html.mjs    빌드 뒤 주소별 HTML (제목 · 설명 · 공유 카드, src/content/seo.json)
scripts/og/              공유 카드 그림(public/og.png) 다시 만들기
docs/DESIGN.md            디자인 원칙 (먼저 읽기)
docs/CONTENT.md           내용을 고치는 법 · 출처 규칙
docs/ARCHITECTURE.md      왜 이렇게 나눴는지
docs/GLOSSARY.md          이 저장소에서 쓰는 말 (화면 이름 ↔ 코드 이름, 움직임)
docs/WORKFLOW.md          큰 변경의 순서 (스펙 → 일감 → 만들기 → 리뷰 두 번 → 회고), 디자인 스킬 검사
```

## 자주 하는 일

| 하고 싶은 것 | 고칠 곳 |
|---|---|
| 행사 추가 · 수정 | `npm run sync:events` 또는 `src/content/events.json` (출처 주소 필수, [CONTENT.md](docs/CONTENT.md)) |
| 지난 프로젝트 고치기 | `src/content/projects.json` (1~3기는 코드에 둔다. GitHub GDSC-DGU 저장소 기준) |
| 새 프로젝트 추가 | 관리자 페이지의 프로젝트에서 등록하고 공개 (`VITE_PROJECTS=live` 를 켠 뒤). 켜기 전에는 `src/content/projects.json` |
| 프로젝트 그림 추가 | 팀 저장소 그림을 webp 로 줄여 `public/project-images/` 에 두고 `projects.json` 의 `cover` · `images` 에 적기 ([CONTENT.md](docs/CONTENT.md)) |
| 팀이 확인한 그림만 보이게 | `src/features/pages/projects/exhibit.ts` 의 `SHOW_UNCLEARED_IMAGES` 를 `false` 로 |
| 5기 모집 일정이 정해지면 | `src/content/recruiting.json` 의 `current` |
| 사이트 안 지원서로 실제 지원 받기 | Vercel 환경변수 `VITE_APPLY_FORM=live` (Preview 는 dev 백엔드, Production 은 운영 백엔드 배포 뒤). 로컬은 `.env.local` 에 같은 값. 켜면 홈 · 지원 안내의 모집 상태도 서버의 현재 모집(API-RCT-001)을 따르고 `recruiting.json` 의 날짜 · `applyUrl` 은 쓰지 않음 |
| 팀원 찾기와 소식을 실제 서버로 | 환경변수 `VITE_TEAMS=live`. 백엔드에 API-BRD-001~005 · 007 · 008 이 배포된 뒤에. 켜면 '예시 화면' 안내가 사라진다. 첨부 칸은 `VITE_BOARD_FILES=live` 도 켜야 보인다. 글쓰기는 Google 로그인 필요 |
| 관리자 게시판 화면을 실제 서버로 | 환경변수 `VITE_ADMIN_BOARDS=live` (팀원 찾기 · 소식과 대시보드의 최근 글 · 댓글). 백엔드에 API-BRD-011~017 이 배포된 뒤에 `VITE_TEAMS=live` 와 함께 ([ADMIN.md](docs/ADMIN.md) 3절). 첨부 칸은 `VITE_BOARD_FILES=live` 도 켜야 보인다. 운영진 Google 로그인 필요 |
| 실제 게시판에 첨부파일을 켤 때 | 환경변수 `VITE_BOARD_FILES=live`. 백엔드에 API-BRD-009 · 010 이 배포되고 버킷이 준비된 뒤에 (`backend/docs/brd-data-model.md` 6절) |
| 프로젝트를 실제 서버로 | 환경변수 `VITE_PROJECTS=live`. 관리자 화면이 서버에 저장하고, 거기서 공개한 것이 아카이브에 더해진다. 백엔드에 API-PRJ-001~009 가 모두 배포된 뒤에 ([ADMIN.md](docs/ADMIN.md) 3절의 확인할 것 먼저). 운영진 Google 로그인 필요 |
| 관리자 사용자 화면을 실제 서버로 | 환경변수 `VITE_ADMIN_USERS=live` (사용자 · 변경 이력). 백엔드에 API-AUTH-006~013 이 모두 배포된 뒤에 ([ADMIN.md](docs/ADMIN.md) 3절). 운영진 Google 로그인 필요 |
| 관리자 모집 화면을 실제 서버로 | 환경변수 `VITE_ADMIN_RECRUIT=live` (회차 · 지원폼 · 평가 기준만, [ADMIN.md](docs/ADMIN.md) 3절). 운영진 Google 로그인 필요 |
| 관리자 지원자 화면을 실제 서버로 | 환경변수 `VITE_ADMIN_APPLICANTS=live` (목록 · 심사 · 면접 일정 · 합격자 등록). `VITE_ADMIN_RECRUIT` · `VITE_ADMIN_USERS` 도 `live` 여야 켜진다. 백엔드에 API-RCT-015 · 016 · 018~021 · 027 · 032 · 033 이 배포된 뒤에 ([ADMIN.md](docs/ADMIN.md) 3절의 표 먼저) |
| 메일 문구와 결과 메일을 실제 서버로 | 환경변수 `VITE_ADMIN_MAILS=live`. `VITE_ADMIN_APPLICANTS` 도 켜져 있어야 한다. 백엔드에 API-RCT-022~026 · 029 · 034 가 배포된 뒤에. **켜면 지원자에게 진짜 메일이 간다** ([ADMIN.md](docs/ADMIN.md) 3절) |
| 멤버 수 · 연락처 · 데모데이 | `src/content/chapter.json` |
| 개인정보 처리방침 고치기 | `src/content/privacy.ts` (시행일도 새로, [CONTENT.md](docs/CONTENT.md)) |
| 화면 문구 | `src/content/` 의 그 화면 파일 (`home.ts`, `about.ts`, `recruits.ts` …) |
| 메뉴 이름 · 순서 | `src/config/places.ts` · `src/config/menu.ts` |
| 링크 · 주소 | `src/config/site.ts` (null 이면 화면에서 숨김) |
| Spring Boot API 붙이기 | `.env.local` 에 `VITE_DATA_SOURCE=http` → 주소는 `data/http/httpRepositories.ts`, 응답 모양 차이는 `data/http/adapters.ts` 에서 맞춤 |
| 운영(gdgoc-dgu.com)에서 로그인 · 팀원 찾기 · 관리자 열기 | Vercel **Production** 환경변수 `VITE_AUTH=google` + `VITE_GOOGLE_CLIENT_ID`(로그인 · 초대 · 관리자), `VITE_TEAMS=live`(팀원 찾기 · 소식). 운영 백엔드가 배포된 뒤에 함께 켠다. 그 전에는 예시 화면이라 메뉴, 검색, 사이트맵에서 빠지고 주소는 404 (`config/openParts.ts`). 로컬에서 운영처럼 보려면 `VERCEL_ENV=production npm run build` |
| 로그인만 실제로 켜기 | Vercel 환경변수 `VITE_AUTH=google` + `VITE_GOOGLE_CLIENT_ID` (공개 데이터는 예시 그대로). 배포본의 `/api` 는 `vercel.json` 이 Cloud Run 으로 넘긴다: gdgoc-dgu.com → prod `backend`, 그 밖(dev.gdgoc-dgu.com · PR 미리보기) → dev `backend` |
| 새 페이지 만들기 | `features/pages/` 에 페이지 → `app/pageModules.ts` · `app/lazyPages.tsx` · `app/router.tsx` 에 한 줄씩 → 메뉴에 넣으려면 `config/places.ts` · `config/menu.ts` → `content/seo.json` |

## 실제 정보가 필요한 것

화면에 지어낸 정보를 넣지 않으려고 비워 둔 자리입니다.

- 공식 로고 SVG (지금 머리말은 `public/brand/gdg-dgu-logo.png`)
- 2–4기 활동 사진 (챕터 드라이브에는 1기 사진만 있다. 2–4기 폴더는 신청서뿐)
- 프로젝트 그림 30장의 팀 확인 (`teamCleared`, 지금은 확인 전이지만 보이게 해 둠)
- 5기 모집 일정 · 선발 절차
- 4기 운영 계획 날짜(휴회 주, MT 등)는 팀 계획 기준이라 공개 행사 페이지가 올라오면 맞춰 봐야 합니다

## 팀에서 정할 것

이 레포의 구조는 하나의 제안입니다. G-Sprint FE 결정 사항과 맞춰 보세요.

- 폴더 구조 (기능별 `features/` 로 나눌지)
- 서버 데이터 관리: 지금은 TanStack Query (`data/queries.ts`). 같은 데이터를 여러 곳에서 써도 한 번만 부름
- 내용 관리: 지금은 저장소 JSON + 검사 테스트. 운영진이 글을 올리게 되면 관리자 페이지 + API 로 옮김
- 스타일 방식: 지금은 CSS Modules + 디자인 토큰(`styles/tokens.css`)
- CI/CD: 노션에 'GitHub Actions + Vercel' 메모가 있지만, 정해 둔 스택은 Firebase Hosting 입니다. 하나로 정리가 필요합니다
