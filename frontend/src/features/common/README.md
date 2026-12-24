# 공통 부품

규칙은 [`docs/DESIGN.md`](../../../docs/DESIGN.md). 여기는 무엇이 있는지만 적습니다. 자세한 쓰는 법은 각 파일 맨 위 주석에 있습니다.

| 부품 | 언제 |
|---|---|
| `PageEnd` | 화면 마지막 권유: 큰 제목, 두 줄, 버튼 하나. 바로 아래 꼬리말과 한 면으로 이어집니다 |
| `Chips` | 하나를 고르는 칩 묶음. 고른 것만 검정 |
| `CropPhoto` · `PhotoCaption` | 활동 사진. 얼굴이 잘리지 않게 자르고, 기수와 날짜를 적습니다 |
| `Dialog` | 팝업. 되돌릴 수 없는 일과 쓰다가 나갈 때만. 폰은 아래 시트 |
| `Notice` · `Failed` · `Empty` | 끝났거나 할 수 없는 화면, 불러오지 못했을 때, 비었을 때 |
| `StepList` | 순서가 있는 단계 |
| `Highlight` | 찾은 말 표시 |
| `Glyphs` | 글자 대신 쓰는 작은 그림 (꺾쇠) |

입력칸은 `features/form/`, 관리자 화면의 부품은 `features/admin/ui` 에 있습니다.

## 전역 class (styles/global.css)

| class | 뜻 |
|---|---|
| `.container` | 본문 틀 (1280, 좌우 여백) |
| `.page-top` · `.page-title` · `.page-lead` | 화면 첫머리 |
| `.band` · `.band.soft` | 구역 (흰 면 · 옅은 회색 면) |
| `.band-head` · `.band-title` · `.band-sub` · `.band-more` | 구역 머리, 제목, 한 줄, 끝 버튼 자리 |
| `.btn-primary` · `.btn-secondary` · `.btn-sm` | 주 버튼(한 화면에 하나) · 두 번째 버튼 · 작은 크기 |
| `.btn-plain` · `.btn-danger` | 글자만 있는 버튼 · 되돌릴 수 없는 일(팝업 안에서만, `.btn-primary` 와 같이) |
| `.link-text` | 글 속 링크 |
| `.on-dark` · `.on-light` | 검정 면 위의 글자와 선 · 그 안에 다시 놓인 흰 판 |
| `.num` · `.fade-in` · `.visually-hidden` | 숫자 글꼴 · 나타나는 움직임 · 화면 읽기 프로그램용 글자 |
