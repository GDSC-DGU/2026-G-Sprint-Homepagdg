# 관리자 화면 (/admin) — 2단계가 알아야 할 약속 · 부품 쓰는 법

구조 · 데이터 · API 붙이는 법 · 권한 표는 [`docs/ADMIN.md`](../../../docs/ADMIN.md). 여기는 **만들 때 옆에 펴 두는 쪽지**입니다.

## 1. 내 폴더만 고친다

| 담당 | 고치는 곳 |
|---|---|
| 게시판 · 프로젝트 · 콘텐츠 | `boards/` `projects/` `contents/` + `data/boards/` `data/projects/` `data/contents/` |
| 사용자 | `users/` + `data/users/` |
| 모집 | `recruit/` + `data/recruit/` |
| 기초 (고치지 않음) | `ui/` `shell/` `auth/` `dashboard/` `data/common/` `data/*.ts` `screens.ts` `routes.tsx` `AdminRoot.tsx` |

공통 부품에 바랄 점은 고치지 말고 자기 폴더에 `NOTES.md` 로 적어 주세요. 자기 폴더 안에서 부품을 감싸 쓰는 것은 자유입니다.

## 2. 구역 폴더 약속

- `<구역>/index.ts` 가 **페이지 컴포넌트를 아래 이름 그대로** 내보냅니다. 주소 · 이름은 `screens.ts` 가 정하고 `routes.tsx` 가 연결합니다.

  | 폴더 | 내보낼 이름 → 주소 |
  |---|---|
  | `boards` | `TeamsBoardPage` /admin/boards/teams · `CommunityBoardPage` /admin/boards/community · `CommunityWritePage` /admin/boards/community/write |
  | `projects` | `ProjectListPage` /admin/projects · `ProjectWritePage` /admin/projects/write (수정은 `?id=`) |
  | `contents` | `PhotosPage` /admin/contents · `ReviewsPage` /admin/contents/reviews |
  | `users` | `UsersPage` /admin/users · `UserHistoryPage` /admin/users/history |
  | `recruit` | `RecruitFormPage` /admin/recruit/form · `RecruitCriteriaPage` …/form/criteria · `ApplicantsPage` …/applicants · `ApplicantDetailPage` …/applicants/:applicantId · `MailTemplatesPage` /admin/recruit/templates |

- 화면은 `PageHeader` 로 시작합니다. 제목과 한 줄 설명은 `screenById('P-…')` 의 `title` · `summary` (메뉴 이름과 같은 말).
- 팝업(P-AMB-02 등)은 주소가 없으니 그 페이지 안의 부품으로 자기 폴더에 둡니다.
- 링크는 `adminPath` 로: `adminPath.applicant(id)` · `adminPath.projectWrite(id)` (`screens.ts`).
- 대시보드는 게시판 관리로 `?post=<id>` · `?comment=<id>` 를 붙여 보냅니다. 받아서 그 행을 강조하면 좋습니다 (선택).

## 3. 데이터: store · seed · repo

```ts
import { useQuery, useMutation } from '@tanstack/react-query'
import { errorMessage } from '../data/common/errors'
import { adminKeys } from '../data/queryKeys'
import { useAdminRepos } from '../data/useAdminData'

const repos = useAdminRepos()
const posts = useQuery({ queryKey: adminKeys.section('boards', 'posts', board, query), queryFn: () => repos.boards.listPosts(board, query) })
const remove = useMutation({ mutationFn: (ids: string[]) => repos.boards.deletePosts(board, ids) })
```

- 화면은 **repos 만** 씁니다 (store 를 직접 읽지 않기: 서버로 바꿔도 화면 코드가 그대로이도록).
- 저장 · 삭제가 store 를 바꾸면 `['admin']` 쿼리가 **저절로 다시 불립니다**. mutation 뒤 invalidate 는 필요 없습니다.
- 쿼리 key 는 꼭 `adminKeys.section(…)` 으로 (`'admin'` 으로 시작해야 위 자동 갱신 · '처음으로'가 먹습니다).
- 구역 파일 네 개: `data/<구역>/types.ts`(명세 API 모양) · `seed.ts`(처음 데이터) · `repository.ts`(인터페이스 = API 한 줄씩) · `mockRepository.ts`(예시 구현).
  - mock 은 `respond(() => …)` 로 감쌉니다 (200–400ms 지연 + 복사본). 쓰기 전에 `requireActor(ctx)` (누가 했는지 기록에 씀).
  - 자기 slice 만: `ctx.store.get('users')` · `ctx.store.set('users', (s) => …)`. 다른 구역은 읽기만.
  - 실패는 `throw new AdminRepoError('CONFLICT', '명세 안내 문구')` → 화면은 `errorMessage(e)`. 칸별 오류는 `{ fields: { email: '…' } }`.
  - 모집 mock 도 모든 API 를 흉내 냅니다. 처음 데이터는 지원자 0명이라, 결과 · 메일 · 채점 흐름 테스트는 `createRecruitSampleSeed`(지원자 25명)를 store 에 넣어 씁니다.
- seed 모양(필드)을 바꾸면 그 seed.ts 의 `*_SEED_VERSION` 을 1 올립니다 (탭에 남은 옛 데이터가 그 구역만 새 seed 로 바뀜).
- 처음 데이터는 **공개 사이트와 같은 자료**에서 만듭니다 (지어내지 않기):
  - Teams 글 · 댓글 · 작성자 = 공개 팀원 찾기의 프로토타입 데이터(`features/teams/data/sampleSeed.ts`), 일반 회원 = 그 `SAMPLE_ACCOUNTS`
  - Community 공지 · 세션 · 행사 = 지금 기수의 공개 일정(`content/events.json`), 활동 후기 = `content/story.ts` voices, 홈 사진 = 공개 홈 첫 화면(`content/home.ts` HOME_PHOTOS), 프로젝트 = `content/projects.json`
  - 모집 = `content/recruiting.json` 기준 (5기 모집 전: 지원폼 임시 저장본 · 지원자 0명). 관리자 계정은 `운영진A` 같은 역할 이름, 이메일은 `@example.com`
- '예시' 표시는 `sample.ts` 의 `ADMIN_SAMPLE`(= `!PROTOTYPE`)일 때만: 탭 제목 '(예시)' · 사이드바 '예시 화면' · 문구 끝의 '예시 화면이라 …'(`sampleOnly('…')`).
  프로토타입 보기(개발 · 테스트 · `VITE_PROTOTYPE=true`)에서는 운영 중인 화면처럼 보입니다. 로그인은 공개 로그인(`/login`)의 [예시 운영진으로 로그인]입니다.
  공개 사이트에 없는 자리(소식의 회원 글 · 댓글)도 예시 화면에서만 보입니다. 홈 사진과 포스터는 예시 화면에서만 예시 그림입니다. `screens.test.ts` 가 두 경우를 확인합니다.
- `data/users/seed.ts` 맨 앞의 예시 관리자 계정(`ADMIN_ACCOUNT_SEED`)은 지우지 마세요 (운영진A 로 들어가는 길이 깨집니다).
- 서버 일(메일 발송 · 업로드 · AI 채점)은 흉내만: 진행 표시 → 결과. 실제 네트워크 요청 금지. 업로드는 `repos.uploads.upload(file, 'postAttachment')` (object URL). 프로젝트 이미지는 `repos.projects.uploadImage(file)` (API-PRJ-005), 홈페이지 콘텐츠는 파일을 저장 요청에 바로 넣는다 (`repos.contents.addImage(file)` 등, API-OPS-003 · 006~008).

## 4. 권한

```ts
import { useAdminActor } from '@/features/admin/auth/authContext'
import { canDeactivateUser } from '../data/permissions'

const actor = useAdminActor()                                  // { id, role: 'ADMIN' }
const d = canDeactivateUser(actor, user, activeAdmins)         // { allowed: true } | { allowed: false, reason: '자기 자신은 …' }
<Button variant="secondary" size="xs" disabledReason={d.allowed ? undefined : d.reason}>비활성화</Button>
```

- 막힌 버튼은 숨기지 말고 `disabledReason`. 초점이 닿고 이유를 읽습니다. 메뉴째 숨기는 것은 `AREA_ACCESS` (기초 담당).
- mock 도 같은 함수로 한 번 더 막습니다 (서버처럼): `if (!d.allowed) throw new AdminRepoError('FORBIDDEN', d.reason)`.

## 5. 부품 (`@/features/admin/ui`)

```tsx
import { Button, DataTable, Dialog, PageHeader, useConfirm, useToast } from '@/features/admin/ui'
```

**페이지 머리 · 판**
```tsx
<PageHeader title={screen.title} description={screen.summary} actions={<Button onClick={openAdd}>사용자 추가하기</Button>} />   // h1 + 탭 제목
<PageHeader back={{ to: adminPath.projects, label: '프로젝트' }} title="프로젝트 수정" />
<Panel title="홈 사진" actions={…}>…</Panel>   // 영역 묶음 (h2)
<Facts items={[['작성자', '김민준 4기'], p.edited && ['마지막 수정', …]]} />   // 이름과 값. 빈 값의 줄은 그리지 않음
```

**버튼** — 주 버튼(primary)은 한 화면에 하나. `size`: `lg` 48 · `md` 40(기본) · `sm` 36(선택 줄) · `xs` 32(표 안)
```tsx
<Button busy={saving} type="submit">저장</Button>
<Button variant="secondary" size="xs">수정</Button>
<Button variant="dangerLine">글 삭제하기</Button>   // 확인 팝업을 여는 버튼 (흰 바탕 빨간 글자)
<Button variant="danger">글 1개 삭제하기</Button>   // 그 확인 팝업 안에서만
<IconButton label="1번째 사진 뒤로"><IconChevron dir="right" /></IconButton>   // 그림만 있는 버튼
<Button variant="ghost">닫기</Button>             // 글자만: 팝업의 닫기, 선택 해제
<ButtonLink to={adminPath.communityWrite}>글쓰기</ButtonLink>
```

**툴바 · 표 · 페이지**
```tsx
<Toolbar
  start={<FilterTabs label="분류" options={[{ value: 'all', label: '전체', count: 24 }, …]} value={cat} onChange={setCat} />}
  end={<SearchBox label="글 검색" placeholder="제목, 내용, 작성자 검색" value={q} onSearch={setQ} />}   // 입력을 멈추면 바로 찾는다
/>
// 줄을 고르면 Toolbar 자리에 대신
<BulkBar count={n} onClear={clear} all={{ total, onSelect: pickAll }}>
  <Button variant="dangerLine" size="sm" onClick={removeSelected}>글 {n}개 삭제하기</Button>
</BulkBar>
<DataTable caption="글 목록" fixed rows={data?.items} rowKey={(r) => r.id} loading={isFetching} error={isError && errorMessage(error)}
  empty={<EmptyState title="검색 결과가 없습니다" description="…" action={…} />}   // 비면 표 대신 이것만
  onRowOpen={setOpen} openKey={open?.id}                                    // 줄을 누르면 오른쪽 판 (Dialog size="side")
  phone={(r) => <PhoneRow title={r.title} sub="…" onOpen={() => setOpen(r)} />}   // 폰에서는 표 대신 한 줄씩
  footer={data && <TablePager data={data} label="글 목록 쪽" onPage={setPage} onPageSize={setSize} />}
  selection={{ selected, onChange: setSelected, label: (r) => `${r.title} 선택` }}
  sort={sort} onSortChange={setSort}
  columns={[{ key: 'no', header: '번호', cell: (r) => r.no, width: '72px', align: 'end' },
            { key: 'title', header: '제목', cell: (r) => <RowTitle onOpen={() => setOpen(r)}>{r.title}</RowTitle>, rowHeader: true },
            { key: 'actions', header: '관리', hideHeader: true, cell: (r) => <Button variant="secondary" size="xs" aria-label={`${r.title} 삭제`}>삭제</Button> }]} />
```
- `fixed` 면 칸 너비가 고정되고(걸러도 흔들리지 않음) 너비를 비운 칸이 나머지를 가집니다. 긴 글자는 말줄임.
- 줄을 날짜 같은 것으로 묶으려면 `groupOf={(r) => ({ key, label })}` (이미 그 순서로 정렬한 줄을 줍니다. 지원자의 면접 날짜).
- 표는 넓으면 자기 상자 안에서만 가로로 넘어갑니다 (`minWidth`, 기본 720). 페이지 전체 가로 넘침은 0 이어야 합니다.
- 행을 눌러 다른 화면으로 가면(지원자) `RowTitle` 과 `PhoneRow` 에 `link={{ to, state }}` 를 줍니다. 이름이 진짜 링크가 됩니다 (행 전체 onClick 만으로는 키보드가 못 갑니다).
- 줄에 여는 버튼([수정])이 따로 있으면 `RowTitle` 에 `onOpen` 을 주지 않고 글자만 둡니다 (사용자).
- 종류나 기간처럼 고를 것이 많은 거르기는 `<InlineSelect label="종류" width={216} … />`, 직접 고르는 기간은 `<DateRange … />`.
- 같은 행의 버튼은 `aria-label` 에 무엇의 버튼인지 ('예시 멤버 01 수정').

**팝업 · 확인 · 토스트**
```tsx
<Dialog open={open} onClose={close} guarded={dirty} title="후기 추가" size="side" onSubmit={save}
  footer={<><Button variant="ghost" onClick={close}>닫기</Button><Button type="submit" busy={saving}>저장하기</Button></>}>
  …폼…
</Dialog>
const confirm = useConfirm()
if (!(await confirm(deleteConfirm('글', rows.length, '홈페이지에서 바로 사라집니다. 삭제하면 되돌릴 수 없습니다.', rows.map((r) => r.title))))) return
toast.success(doneMessage('글', rows.length, '삭제'))   // '글 3개를 삭제했습니다.'
toast.info('대표 이미지를 추가해야 공개할 수 있습니다.', { label: '이미지 추가하기', onClick: goEdit })   // 이어서 할 일 하나
toast.error(errorMessage(e))
```
- `<dialog>` + showModal: 초점 가두기 · Esc · 닫으면 연 버튼으로 초점. 배경 클릭으로 닫지 않습니다. 닫을 수 없는 팝업은 `dismissible={false}`.
- `size="side"`: 화면 오른쪽 판 (한 줄 자세히 · 추가와 수정). 쓰던 내용이 있으면 `guarded` 를 주고 `onClose` 에서 `leaveConfirm(editing, '닫기')` 로 묻습니다.
- **팝업 안 오류는 팝업 안 글로** (팝업이 열린 동안 바깥 토스트는 화면 읽기가 못 읽습니다). 한 덩어리로 알릴 때는 `<Callout tone="warn|danger|info">` (저장하면 생기는 일 · 못 한 일 · 방금 한 일).
- 새 알림이 앞의 알림을 대신합니다. 직접 닫아야 하는 오류만 남아 두 개까지 보입니다.
- 저장한 뒤에는 새 값을 받을 때까지 버튼을 처리 중으로 둡니다: `await list.refetch({ cancelRefetch: false })` (모집 화면). 저장했는데 '저장 전'이 잠깐 남아 보이지 않게.
- 확인 팝업에 누르기 전에 볼 값(받는 주소 등)은 `facts`, 누르면 생기는 일이 여럿이면 `points`(한 줄에 하나), 대상이 사람이면 `unit: '명'`.
- 확인 문구 규칙 (`ui/confirmText.ts`): 제목은 '~할까요?', 본문은 생기는 일 한두 문장, 확인 버튼은 누르면 일어날 일('글 3개 삭제하기'), 그만두는 버튼은 '닫기'(쓰던 글을 두고 나갈 때만 '계속 작성하기'). 단위: 개 · 명 · 건 · 장.

**폼** — label · 도움말 · 오류가 입력 칸에 이어집니다. 비워도 되는 칸에는 `optional`('(선택)'이 붙음). 오류가 있으면 도움말 자리에 오류가 나옵니다. 제출 때 `focusFirstInvalid(formEl)`.
```tsx
<TextField label="제목" required value={title} onChange={…} error={errors.title} limit={60} help="…" />   // 글자 수와 '3자를 줄여 주세요.' 가 저절로
<TextArea label="상세 설명" optional limit={200} … />
<TextField label="최대 글자 수" unit="자" inputMode="numeric" … />   // 단위는 칸 안 오른쪽에
<SelectField label="기수" placeholder="기수 선택" options={[{ value: '4', label: '4기' }]} … />
<Checkbox label="공개" description="끄면 홈에서 바로 숨깁니다." checked={isPublic} onChange={…} />
<RadioGroup legend="관리 유형" name="role" look="cards" options={[{ value: 'GENERAL', label: '일반 회원' }, …]} value={role} onChange={setRole} />   // cards 나란한 칸 · chips 짧은 칩(기수)
<CheckGroup legend="지원 파트" options={TRACKS} values={tracks} onChange={setTracks} />   // 여러 개 고르기. look="list" 한 줄에 하나 · all="모든 파트" 비우면 모두
<SwitchRow label="홈페이지에 공개" description="저장하면 바로 공개됩니다." checked={isPublic} onChange={…} />
<DateTimeField kind="datetime-local" stepMinutes={10} label="면접 일시" help="10분 단위 · 한국 시간" … />
<FileDrop label="대표 이미지" pickLabel="이미지 선택하기" replaceLabel="이미지 바꾸기" rule={FILE_RULES.projectImage} value={thumb} busy={uploading} onSelect={upload} onClear={() => setThumb(null)} />
```

**그 밖**
```tsx
<StatusBadge tone="danger">발송 실패</StatusBadge>       // success · danger · warning · pending · locked · muted · neutral (뜻은 글자, 색은 거들기)
<Tabs label="지원서" items={[…]} value={tab} onChange={setTab} />                 // 화면 안 영역
{dirty && <SaveBar><Button busy={saving} onClick={save}>평가 기준 저장하기</Button></SaveBar>}   // 긴 편집 화면: 수정한 내용이 있을 때만 화면 아래에 붙는 줄
<EmptyState title="검색 결과가 없습니다" description="…" action={…} />
formatDateTimeLong(iso)  // '2026.10.23(금) 14:00'  · formatDate · formatPeriod · relativeTime · formatWhen(표 안의 올린 때 '오늘 08:20')
maskStudentId('2026000042')  // '2026****42'
```

## 6. 지킬 것 (BRIEF)

- 문구는 ~습니다체, 명세 안내 문구가 있으면 그대로. 13px 미만 한글 금지.
- 색만으로 상태를 말하지 않기 (StatusBadge · 음영 행에는 글자도). 장소색(구글 4색)은 관리자 화면에 쓰지 않음.
- 누르는 곳 44 (표 안 작은 버튼 32 + 사이 8). 키보드로 모든 기능.
- 공개 사이트가 쓰지 않는 react-router 부품(`Routes` · `Route` · `Navigate` · `Form` …)은 쓰지 않습니다: 공개 페이지와 같이 받는 공통 파일이 커집니다. 이동은 `useNavigate` · `<Redirect>`(`shell/Redirect`) · `<Link>`.
  `useBlocker` 는 공개 팀원 찾기 글쓰기도 쓰므로 써도 됩니다 (작성 중 이탈 확인: `boards/useLeaveGuard.ts`).
- 새 라이브러리는 꼭 필요할 때만 (기초 담당과 먼저 이야기).
