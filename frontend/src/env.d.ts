interface ImportMetaEnv {
  readonly DEV: boolean
  /** 'http' 이면 Spring Boot API, 아니면 예시 데이터 */
  readonly VITE_DATA_SOURCE?: 'mock' | 'http'
  readonly VITE_API_BASE?: string
  /** 로그인 방식. 'google' 이면 실제 Google 로그인, 'example' 이면 예시 계정. 비우면 VITE_DATA_SOURCE 를 따른다 (http → google) */
  readonly VITE_AUTH?: 'google' | 'example'
  /** 'live' 이면 사이트 안 지원서가 실제 API(/api/v1/recruitments/...)로 지원을 받고, 모집 상태도 서버의 현재 모집을 따른다. 그 밖에는 예시 지원서 · recruiting.json 날짜 (config/site.ts APPLY_FORM_LIVE) */
  readonly VITE_APPLY_FORM?: 'live'
  /** 'live' 이면 팀원 찾기(/teams)가 실제 게시판 API(/api/v1/posts ...)를 부르고, 소식(/news)이 생긴다. 그 밖에는 예시 글 (features/teams/data/httpRepository.ts) */
  readonly VITE_TEAMS?: 'live'
  /** 'live' 이면 관리자 모집 화면(회차 · 지원폼 · 평가 기준)이 실제 API(/api/v1/admin/...)를 부른다. 그 밖에는 예시 데이터 (data/recruit/httpRepository.ts) */
  readonly VITE_ADMIN_RECRUIT?: 'live'
  /** 'live' 이면 관리자 사용자 화면(사용자 · 변경 이력)이 실제 API(/api/v1/admin/users ...)를 부른다. 그 밖에는 예시 데이터 (data/users/httpRepository.ts) */
  readonly VITE_ADMIN_USERS?: 'live'
  /** 'live' 이면 관리자 지원자 화면(목록 · 심사 · 면접 일정 · 회원 등록)이 실제 API 를 부른다. VITE_ADMIN_RECRUIT · VITE_ADMIN_USERS 도 live 여야 켜진다 (data/recruit/httpApplications.ts) */
  readonly VITE_ADMIN_APPLICANTS?: 'live'
  /** 'live' 이면 메일 문구와 결과 메일이 실제 API 를 부른다. 지원자에게 진짜 메일이 간다. VITE_ADMIN_APPLICANTS 도 켜져 있어야 한다 (data/recruit/httpMails.ts) */
  readonly VITE_ADMIN_MAILS?: 'live'
  /** 'live' 이면 관리자 프로젝트 화면이 실제 API(/api/v1/admin/projects ...)를 부르고, 거기서 공개한 프로젝트가 아카이브에 더해진다(/api/v1/projects). 그 밖에는 예시 데이터와 projects.json 만 */
  readonly VITE_PROJECTS?: 'live'
  /** 'live' 이면 관리자 게시판 화면(팀원 찾기 · 소식)이 실제 API(/api/v1/admin/posts ...)를 부른다. 그 밖에는 예시 데이터 (data/boards/httpRepository.ts) */
  readonly VITE_ADMIN_BOARDS?: 'live'
  /** 'live' 이면 위 두 실제 게시판에 첨부파일 칸이 보인다 (/api/v1/files). 서버에 버킷이 준비된 뒤에 켠다 */
  readonly VITE_BOARD_FILES?: 'live'
  /** Google 로그인 버튼의 웹 클라이언트 ID (공개 값. 로그인 방식이 google 일 때 쓴다) */
  readonly VITE_GOOGLE_CLIENT_ID?: string
  /** 'hash' 이면 #/projects 형태 주소 (정적 미리보기용), 아니면 /projects */
  readonly VITE_ROUTER?: 'browser' | 'hash'
  /** 'true' 이면 지원하기 '개발' 버튼(모집 중 ↔ 모집 기간 아님)을 보인다. Vercel PR 미리보기는 자동으로 'true' (vite.config.ts) */
  readonly VITE_DEV_SWITCH?: string
  /** 'production' 이면 운영 빌드. vite.config.ts 가 Vercel 의 VERCEL_ENV 로 넣으므로 직접 적지 않는다 (config/openParts.ts) */
  readonly VITE_DEPLOY?: 'production' | ''
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
