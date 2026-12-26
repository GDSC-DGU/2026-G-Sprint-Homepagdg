# 설계 메모

목표는 **다음 기수가 고치기 쉬운 코드**입니다. 그래서 "바뀔 가능성이 큰 것"을 한곳에 모으고, 그것만 바꾸면 되도록 나눴습니다.

| 바뀔 것 | 모아 둔 곳 | 쓴 패턴 |
|---|---|---|
| 메뉴 구성, 이름, 주소 | `config/places.ts` · `config/menu.ts` | 데이터 주도 설정 |
| 링크 · 연락처 · G-Sprint 일정 | `config/site.ts` | 설정 한 곳 (null 이면 숨김) |
| 화면 문구 | `content/<화면>.ts` (`home.ts`, `recruits.ts` …) | 문구와 코드 분리, 테스트가 말투를 검사 |
| 실제 기록 (행사 · 프로젝트 · 기수 · FAQ) | `content/*.json` + `content/validate.ts` | 내용과 코드 분리, 불러올 때 검사 |
| 데이터 출처 (JSON 스냅샷 → Spring Boot) | `data/` | Repository + 의존성 주입 |
| 서버 응답 모양 | `data/http/adapters.ts` | Adapter |
| 불러오기 · 캐시 | `data/queries.ts` | TanStack Query |
| 검색 방법 (키워드 → Gemini) | `services/search/`, `SearchService` | Strategy |
| 프로젝트 그림 · GitHub 숫자 | `content/projects.json` 의 `cover` · `images` · `languages` … | 내용과 코드 분리 |
| 관리자 화면 (예시 데이터) | `features/admin` (구역별 `data/<구역>/` Repository · seed, 권한 `data/permissions.ts`) → [ADMIN.md](ADMIN.md) | Repository + 예시 store, 늦게 받는 한 덩어리 |

## 1. 메뉴 이름은 한 곳에

메뉴, 화면 제목, 검색 결과가 `config/places.ts` 의 이름을 같이 씁니다. 메뉴 순서는 `config/menu.ts` 이고, 페이지를 옮길 때 미는 방향도 이 순서를 따릅니다.
페이지를 더할 때는 `PlaceId` 타입에도 이름을 넣어야 합니다. 빠뜨리면 타입 오류로 알려 줍니다.

## 2. Repository + 의존성 주입

```mermaid
flowchart LR
  C[컴포넌트] -->|useSchedule 등| Q[queries.ts · TanStack Query]
  Q -->|useRepositories| R[Repositories 인터페이스]
  R --> N[snapshot · src/content JSON]
  R --> M[mock · 테스트용]
  R --> H[http 구현]
  H --> A[adapters.ts]
  H --> S[Spring Boot API]
  S --> G[Gemini API]
```

- 컴포넌트는 `queries.ts` 의 훅만 씁니다. 데이터가 예시인지 서버인지 모릅니다.
- 어떤 구현을 쓸지는 `RepositoryProvider` 한 곳에서 정합니다. 기본은 저장소 JSON(snapshot), `.env` 에 `VITE_DATA_SOURCE=http` 면 Spring Boot.
- 서버가 없어도 실제 기록을 보여줄 수 있게 snapshot 을 기본으로 둡니다. 서버가 생기면 같은 인터페이스로 바꿔 끼웁니다.
- 테스트할 때는 `RepositoryProvider value={가짜}` 로 원하는 데이터를 넣을 수 있습니다.

## 3. 서버 응답은 믿지 않는다 (Adapter)

`fetch` 결과를 `as T` 로 넘기면, 서버가 조금만 달라도 화면 곳곳이 조용히 깨집니다.
그래서 `adapters.ts` 가 응답을 한 줄씩 읽어 화면 모양으로 바꾸고, 못 읽는 줄은 버립니다.

- `{ content: [...] }`(Spring Page), `{ data: [...] }` 를 벗김
- 대문자 enum(`SPRINT`), `2026-10-27T18:00:00` 같은 날짜를 맞춤
- 화면이 모르는 장소 · 종류는 그 줄만 버림
- `adapters.test.ts` 가 가짜 `fetch` 로 이 약속을 확인합니다. BE 명세가 나오면 이 테스트부터 맞추면 됩니다.

## 4. 불러오는 중 · 실패 · 비어 있음을 나눈다

예전에는 셋 다 "빈 목록"으로 보였습니다. 서버가 죽어도 "일정이 없습니다"로 보이는 문제가 있었습니다.

- TanStack Query 의 `isPending` · `isError` 로 문구를 나눕니다.
- 화면을 그리다 오류가 나면 라우터의 `errorElement`(ErrorPage)가 안내를 보여줍니다. 페이지 파일을 받지 못했을 때도 여기로 오며, 인터넷이 끊긴 것이면 연결되는 대로 스스로 다시 엽니다.

## 5. 검색은 갈아 끼울 수 있게 (Strategy)

`SearchService` 를 따르는 구현이면 키워드든 서버(Gemini)든 갈아 끼울 수 있습니다. 지금은 키워드와 같은 뜻 낱말로 찾습니다 (`services/search/`).

## 6. 상태는 주소에

거르기, 검색어, 쪽 번호, 고른 탭은 주소에 둡니다 (`?part=BE&page=2`). 새로고침하거나 뒤로 와도 보던 그대로이고, 링크로 나눌 수 있습니다.
여러 화면이 같이 보는 상태는 로그인(`features/auth`)뿐이라 전역 상태 도구를 쓰지 않습니다.

## 7. 순수 로직은 lib/ 로, 테스트와 함께

날짜, 일정 정렬, 검색 점수, 지원서 검사, 모집 상태, 글자 다듬기(하이픈 낱말이 꺾이지 않게, `lib/text.ts`)는 DOM 없이 계산합니다.
그래서 `npm test` 로 바로 확인할 수 있고, 화면 코드는 짧아집니다.

## 8. 내용은 JSON, 화면은 코드

- 행사 · 프로젝트 · 기수 · FAQ · 모집 기록은 `src/content/*.json` 에 있습니다. 출처 주소가 없는 줄은 넣지 않습니다.
- `content/validate.ts` 가 불러올 때 모양을 검사하고, `content.test.ts` 가 날짜 형식 · 조사 띄어쓰기 · 이름 통일 · 숫자와 실제 줄 수가 맞는지 확인합니다.
- 공개 프로젝트 수는 `PUBLIC_PROJECTS`(GitHub GDSC-DGU 조직 저장소) 하나로 셉니다. 화면마다 따로 세지 않습니다.
- 행사 목록은 `npm run sync:events` 로 gdg.community.dev 에서 받아옵니다. 자세한 규칙은 [CONTENT.md](CONTENT.md).

## 9. 처음 받는 파일을 줄인다

- 홈만 처음 받는 파일에 넣고, 나머지 페이지는 들어갈 때 받습니다 (`app/lazyPages.tsx`).
- 관리자 화면(`/admin/*`)은 공개 사이트 틀 밖의 별도 틀이고, 들어갈 때 한 덩어리로 받습니다 (미리 받지 않음, [ADMIN.md](ADMIN.md) 6장).
- 받는 동안 머리말 · 꼬리말은 그대로 두고 본문 자리 높이만 잡아 둡니다.
- 파일 하나로 묶어야 하는 미리보기(아티팩트)는 `VITE_SINGLE_FILE=1` 로 다시 한 파일로 합칩니다.

## 10. 하위 페이지의 계산은 화면 밖에서

- 홈의 다가오는 일정에 매주 화요일 정기 세션 채우기(`home/regularSessions.ts`), 지원하기 모집 상태별 문구 · 파트 로고(`pages/recruits/status.ts` · `partExamples.ts`), 프로젝트 기수 묶음 · 표지 고르기(`pages/projects/generations.ts` · `exhibit.ts`), G-Sprint 단계(`pages/projects/sprint.ts`)은 DOM 없이 계산하고 테스트합니다.
- 프로젝트 상세는 `/archive/<id>` 주소의 화면입니다. 예전 주소 `/archive?p=<id>` 는 그 화면으로 옮깁니다. 빌드할 때 프로젝트마다 HTML 을 하나씩 만들어(`scripts/route-html.mjs`) 링크를 공유하면 그 프로젝트의 이름과 설명이 보입니다.
- 프로젝트 그림은 `teamCleared` 로 팀 확인 여부를 들고 다닙니다. `SHOW_UNCLEARED_IMAGES` 하나로 '확인된 그림만'으로 바꿀 수 있습니다.

## 11. 접근성에서 지킨 것

- 검색: ↓↑ 를 누르면 초점이 결과 링크로 실제로 옮겨 가 Enter 로 열림. 결과 건수를 화면 읽기 프로그램에 알림. 뒤로 돌아왔을 때는 검색 칸에 초점을 주지 않음 (폰 자판이 결과를 가리지 않게)
- 누르는 것은 44px 이상, 본문 바로가기, 키보드 초점 표시. 13px 보다 작은 글자 없음
- hover 반응은 마우스가 있는 화면에서만 (`@media (hover: hover)`), 움직임은 '동작 줄이기'면 끔
- 머리말이 위에 붙어 있어도 초점이 가려지지 않게 본문 · 꼬리말에만 `scroll-margin-top` (머리말 링크에 초점이 가도 화면이 튀지 않음)
- 저절로 넘어가는 사진에는 멈춤 버튼, 팝업은 Esc 로 닫히고 닫으면 연 버튼으로 초점이 돌아감
- axe 검사(공개 화면 전부와 관리자 화면 전부, 1440 · 390, 팝업과 오류 상태까지): 위반 0건 (2026-12-24)

## 배포할 때

- `/projects` 같은 주소를 그대로 쓰려면 서버가 모든 주소를 `index.html` 로 보내야 합니다.
  Firebase Hosting 이면 `firebase.json` 의 `hosting.rewrites` 에 `{ "source": "**", "destination": "/index.html" }`.
- 그런 설정을 할 수 없는 미리보기는 `VITE_ROUTER=hash` 로 빌드합니다 (`#/projects`).
- 파일 미리보기 창(about:srcdoc · blob: 주소)에서 열리면 라우터가 알아서 메모리 라우터로 바뀝니다 (`app/router.tsx`).
- 프로젝트 그림 폴더는 `/project-images/` 입니다. `/projects` 주소와 이름이 겹치지 않게 일부러 다르게 했습니다 (서버가 폴더를 먼저 찾으면 페이지가 깨질 수 있음).

## 고친 버그 기록

- **'G-' 만 줄 끝에 남음**: 브라우저는 영문 하이픈 뒤에서 줄을 바꿀 수 있어, 폰에서 'G-Sprint' 가 'G-' / 'Sprint' 로 꺾였습니다. 데이터 글자를 그릴 때 하이픈 뒤에 보이지 않는 낱말 이음표(U+2060)를 넣습니다 (`lib/text.ts`).
- **머리말 링크에 초점이 가면 화면이 위로 튐**: `html { scroll-padding-top }` 때문에 붙어 있는 머리말 안 요소까지 '머리말 아래로' 맞추려 했습니다. 본문 · 꼬리말에만 `scroll-margin-top` 을 줍니다.
- **파일 미리보기 창에서 'Failed to construct URL: Invalid URL'**: 해시 라우터는 페이지 주소를 기준으로 URL 을 만드는데, about:srcdoc · blob: 주소는 기준이 될 수 없습니다. http(s) 가 아니면 메모리 라우터를 쓰고 처음 위치는 해시에서 읽습니다.
