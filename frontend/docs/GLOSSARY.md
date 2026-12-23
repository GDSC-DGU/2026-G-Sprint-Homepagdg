# GDGoC DGU 홈페이지 단어장

이 저장소에서 쓰는 말을 한곳에 모았습니다. 문서 · 일감(issue) · 커밋 · 코드 주석 · 리뷰는 이 말을 씁니다.
같은 것을 부르는 다른 말은 _피함_ 에 적었습니다. 화면에 보이는 용어 풀이는 `src/content/glossary.ts` 가 따로 맡습니다 (이 문서는 만드는 사람용).

## 동아리

**GDGoC DGU**:
동국대학교 Google Developer Groups on Campus 챕터. 2기부터 이 이름을 쓰고, 1기는 GDSC DGU 였습니다.
_피함_: GDSC (1기를 말할 때만), 구글 동아리

**기수**:
9월에 시작해 다음 해 7월에 끝나는 한 해의 활동 단위. 프로그램이 열린 시기로 정합니다 (docs/CONTENT.md 4장).
_피함_: 학기 (기수와 다름), 연도

**Organizer**:
그 기수의 챕터를 이끄는 사람. 4기 Organizer 의 확인은 문서에 '4기 Organizer 확인 (날짜)'로 남깁니다.
_피함_: 회장, 리드

**코어 멤버**:
파트마다 세션을 맡아 이끄는 멤버. 일반 멤버보다 먼저 뽑습니다.
_피함_: Core Member, 운영진

**파트**:
Frontend, Backend, AI/ML, Product Design 같은 공부 묶음. 정기 세션은 파트별로 나뉩니다.
_피함_: 트랙, 분과

**정기 세션**:
매주 화요일 18:00 에 파트별로 모이는 실습 모임 (4기).
_피함_: 정기 모임, 스터디 (스터디는 팀원 찾기의 글 종류)

## 프로그램

**G-Sprint**:
4기의 한 학기 팀 프로젝트. 킥오프에서 시작해 데모데이에서 끝납니다.
_피함_: 스프린트, 해커톤

**킥오프**:
G-Sprint 를 여는 날 (10.13).
_피함_: 발대식, 시작일

**데모데이**:
팀이 만든 서비스를 시연하는 날 (4기는 2027.01.22 홈커밍, 선배 기수가 평가). 성과공유회를 겸합니다.
_피함_: 발표회, 최종 발표

**세미나**:
멤버가 주제를 정해 발표하는 한 꼭지. 1~3기 기록은 `content/seminars.json`.
_피함_: 세션 (세션은 그날 모임 전체)

**Camping Seminar · Study Jam · Solution Challenge · 동홍동락 · 동지톤**:
지난 기수의 행사 · 프로그램 이름. 풀이는 `content/glossary.ts`, 이름은 docs/CONTENT.md 1-1 의 '한 가지를 한 이름으로'를 따릅니다.

## 사이트 구조

**장소 (place)**:
`config/places.ts` 의 한 줄. 메뉴 하나 · 지도 건물 하나 · 이름표 하나 · 미리보기 하나가 됩니다.
코드 이름과 화면 이름이 다르니 주의합니다.

| 코드 `PlaceId` | 화면 이름 | 주소 |
|---|---|---|
| `about` | 홈 (GDGoC DGU) | `/` |
| `community` | 소개 | `/about` |
| `projects` | 아카이브 | `/archive` |
| `recruits` | 지원하기 | `/recruits` |
| `teams` | 팀원 찾기 | `/teams` |

_피함_: 페이지 id 와 주소를 섞어 부르기 ('about 페이지'는 홈인지 소개인지 모호합니다. 화면 이름으로 부릅니다)

**지도**:
캠퍼스 그림. 건물이 곧 메뉴입니다 (`features/campus`). 홈 첫 화면에서는 2026-11-16 홈 개편 때 빠졌습니다.
_피함_: 3D 맵, 히어로 이미지

**자세히 보기 창**:
아카이브에서 프로젝트를 누르면 열리는 창 (`?p=<id>`, `features/pages/projects/ProjectSheet.tsx`).
_피함_: 모달, 상세 페이지

**회고**:
멤버가 남긴 한마디 카드 (`content/story.ts` 의 voices). 공개 동의가 있는 것만 보입니다.
_피함_: 후기, 리뷰, testimonial

**검정 띠**:
페이지 사이에 섹션 단위로 칠하는 먹색 면 (`--band-bg`, `data-band="dark"`). 머리말이 그 위에 있으면 머리말도 검정으로 바뀝니다.
_피함_: 다크 섹션, 배너 (배너는 아래 '검정 띠 카드')

**검정 띠 카드**:
아카이브 · 팀원 찾기 머리 아래의 링크 한 장 (`PageHero` 의 `banner`). 한 줄 문장 + 오른쪽 끝 꺾쇠.
_피함_: 히어로 배너, 공지 카드

**dcamp 부품**:
dcamp.kr 구성을 따라 만든 부품 (`src/features/dcamp/`). `DarkHero`(소개 맨 위 검정 머리) · `Evolution`(Our Evolution 기수 줄) · `MissionBand`(사진 한 면 + Mission) · `WorkCards`(How We Work 카드) · `ProgramHero`(지원하기 머리 + 정보 카드 셋) · `DarkProgram`(지원하기 검정 띠 + 주요 활동) · `QuoteRow`(지원하기 회고 줄) · `Process`(지원 절차 01~04) · `StickyCta`(아래 고정 띠). 공통 부품은 `src/features/common/` (`StorySection` · `JoinStrip` · `PhotoStrip`, README.md).

**스냅샷**:
서버가 없을 때 쓰는 저장소 안 JSON (`content/*.json`, `data/snapshot`). 서버가 생기면 `data/http` 로 바뀝니다.
_피함_: 목업 (목업은 `data/mock`, 개발용)

## 디자인 · 움직임

**토큰**:
`src/styles/tokens.css` 의 이름 붙은 값 (색 · 크기 · 시간 · 곡선). 화면 CSS 는 색 · 시간을 토큰으로만 씁니다.
_피함_: 변수, 테마값

**움직임 9가지**:
이즈 아웃 · 이즈 인 · 스프링 · 바운스 · 순차 등장 · 페이드 · 슬라이드 · 확대 전환 · 공유 요소 전환. 어디에 썼는지는 아래 표.

| 이름 | 토큰 | 쓰는 곳 |
|---|---|---|
| 이즈 아웃 | `--ease-out` | 열림 · 나타남 (검색 창, 폰 메뉴, 자세히 보기 창) |
| 이즈 인 | `--ease-in` | 닫힘 · 사라짐. 열림보다 짧게 (`--dur-short-exit` 150ms, `--dur-long-exit` 280ms) |
| 스프링 | `--ease-spring` | 팀원 찾기 '모집 중만 보기' 손잡이 (지도 미리보기는 2026-11-16 홈 개편으로 홈에서 빠짐) |
| 바운스 | `--ease-bounce` | 지금은 쓰는 곳 없음 (홈 '4기의 1년' 이 2026-11-16 홈 개편으로 빠짐) |
| 순차 등장 | `--stagger` 40ms | 페이지마다 한 곳: 소개 How We Work · 지원하기 주요 활동 · 아카이브 G-Sprint 단계 (`hooks/useStaggerReveal.ts`) |
| 페이드 | `.fade-in` | 탭 패널 (FAQ · 아카이브 보기 · 기수), 링크 복사 알림, 검색 결과 |
| 슬라이드 | `--dur-long` | 폰 메뉴가 오른쪽에서 들어오고 오른쪽으로 나간다 |
| 확대 전환 | View Transition `sheet-box` | 목록의 프로젝트 줄 → 자세히 보기 창 |
| 공유 요소 전환 | View Transition `sheet-media` | 대표 프로젝트 그림 → 창 맨 위 그림 |

**홈 움직임 (슈어소프트테크)**:
4기 Organizer 2026-11-16: 홈은 https://www.suresofttech.com/ 의 화면 구성 · 움직임을 그대로 따른다 (위 9가지 표 밖 예외, 홈에만). 그 사이트처럼 섹션 떠오르기는 **AOS 2.3.4**, 넘기는 줄은 **Swiper 14** 를 쓰고 설정 값도 같게 둔다. 3D 원통 · 숫자 · 로고 흐름 · 머리말은 그 사이트도 직접 짠 것이라 우리도 직접 만든다.

| 이름 | 값 | 쓰는 곳 |
|---|---|---|
| 첫 화면 차례로 올라오기 | 40px 아래 · 투명 → 제자리, 0.6초 ease. 이름 0.1 · 한 줄 0.35 · 슬라이드 0.55 · 일정 줄 0.75초 | `home/HomeHero.tsx` |
| 3D 원통 슬라이드 | 면 6장(모자라면 되풀이), 한 칸 0.5초, 옆 면 흑백 · 30%. 5초마다 저절로, 마우스 · 초점 · 멈춤 버튼이면 쉼. 폰은 밀어서 | `home/HomeHero.tsx` (직접) |
| 일정 한 줄 넘김 | Swiper 세로 · 0.5초 · loop · 4초 자동. 멈춤 · 위 · 아래 버튼 | `home/NextTicker.tsx` |
| 떠오르기 | AOS `fade-up` · 0.7초 · once. 늦춤 200 · 250 · 300 · 350 · 400 · 500ms | `home/useReveal.ts` 의 `aos()` · `useReveal()` |
| 하는 일 카드 (폰) | 680 이하에서 Swiper 한 장씩 · 간격 10 · 0.45초 | `home/ActivityGrid.tsx` |
| 프로젝트 줄 넘김 | Swiper 4 · 3 · 2 · 1.2장 (1301 · 981 · 681 · 0), 0.6초, 4장 넘으면 loop, 5초 자동. 진행 막대 0.4초, 멈춤 버튼 | `home/ProjectRail.tsx` |
| 숫자 올라가기 | 0 → 숫자, 2초 easeOutQuart, 칸마다 120ms 늦게 | `home/AboutNumbers.tsx` (`useCountUp`, 직접) |
| 로고 흐름 | 한 프레임 0.6px, 윗줄 왼쪽 · 아랫줄 오른쪽, 마우스 · 초점이면 멈춤 | `home/LogoMarquee.tsx` (직접) |
| 머리말 숨김 · 흰 바탕 | 내리면 숨고 올리면 나타남, 내려가 있으면 흰 바탕 + 그림자 (0.4초, 모든 페이지) | `layout/SiteHeader.tsx` |

모두 '동작 줄이기'면 멈춘다 (저절로 넘김 · 흐름 없음, AOS 끔, 숫자는 끝 숫자). 저절로 넘어가는 것에는 멈춤 버튼을 꼭 둔다.

**사이트 틀 (슈어소프트테크)**:
4기 Organizer 2026-11-16: 본문 틀은 화면 폭의 90% · 가장 넓을 때 1590 (`--max`, `--side` 5%, 폰 20). 머리말 90 (폰 70, `--header-h`): 로고 · 가운데 메뉴(1024 이상. 평소 붙어 있다가 마우스를 올리면 0.3초 동안 벌어지고 흰 판에 아래 칸이 한꺼번에) · 검색 · 전체 메뉴. 메뉴 칸은 `config/menu.ts`. 전체 메뉴는 화면 가득 먹색 (`layout/SitemapMenu.tsx`), 검색은 뒤를 먹색으로 흐리게. 오른쪽 아래 빠른 메뉴(지원하기 · 인스타그램 · 유튜브 · 모든 링크 · 맨 위로, 폰은 아래 띠, `layout/QuickMenu.tsx`).
홈 섹션 머리는 그 사이트처럼 제목 위 영문 이름표(`home/HomeHead.tsx`)와 'View More →' 알약(`MoreLink`)을 쓴다 — 이름표 금지 · 링크 뒤 화살표 금지 규칙의 홈 예외.

그 밖에 전부터 있던 움직임: 페이지를 옮길 때의 좌우 밀기(`app/viewTransitions.ts`), 로고 글자 열림, 카드 · 그림 hover. 모두 transform · opacity 이고 튕기지 않습니다.
_피함_: 애니메이션 (어느 것인지 이름으로 부른다)

**이름표 (eyebrow)**:
제목 위에 얹는 작은 분류 글자. 이 사이트는 쓰지 않습니다 (hallmark 54, impeccable).
_피함_: 키커, 라벨

## 작업

**일감**:
`docs/work/<날짜-주제>/issues/NN-*.md` 의 한 파일. 끝까지 만들어 확인할 수 있는 얇은 한 조각이고, `Blocked by` 로 순서를 적습니다.
_피함_: 티켓, 태스크

**스펙 (기획서)**:
`docs/work/<날짜-주제>/spec.md`. 문제 · 해결 · 사용자 이야기 · 결정 · 범위 밖을 적은 한 장. 두 말은 같은 것을 가리킵니다.
_피함_: PRD

작업 순서는 [WORKFLOW.md](WORKFLOW.md).
