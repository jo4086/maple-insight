# 업데이트 및 소식 탭 (초안)

- 작성일: 2026-12-25
- 상태: 구현 · 검증 완료(2026-12-25, 커밋 전). Codex 구현, Claude 검토 · 수정(응답 필드 `update_notice`, 공식 창 1280×900)
- 우선순위: 중. 사용자가 다음 작업으로 지정(2026-12-25). [REQ005](../REQUIREMENTS/REQ005.md) 1단계의 일부(공지 조회 · 표시)를 먼저 화면으로 만든다. 업로드 날짜 자동 입력 · 마이너 패치 알림은 이 초안 범위 밖.
- 재검토 조건: 목록 표시가 확인되면 REQ005 1단계 나머지(날짜 연결 · 종 알림)를 이어서 정한다.

## 요청 (사용자, 2026-12-25)

공식 홈페이지 업데이트 공지를 넥슨 Open API로 받아 「업데이트 및 소식」 탭에 간단히 보여 준다. 공식 업데이트 페이지 링크를 두고, 누르면 Electron 안에서 공식 페이지가 열린다.

## 설계

### 데이터 (main 프로세스)

- `GET https://open.api.nexon.com/maplestory/v1/notice-update`, 헤더 `x-nxopen-api-key: <NEXON_API_KEY>`. 키는 `process.env.NEXON_API_KEY`(개발: `packages/database/db/.env`를 `src/main/index.ts`가 이미 읽는다). **키는 renderer · 로그 · 에러 문구에 내보내지 않는다.**
- 응답 `{ update_notice: [{ title, url, notice_id, date }] }`(실제 응답으로 확인, 2026-12-25)를 `{ noticeId, title, url, date }[]`로 바꾼다(날짜 최신순).
- 결과 상태를 구분한다: `ok`(목록) · `no-key`(키 없음) · `error`(HTTP 실패 · 네트워크 · 시간 초과 10초, 사용자용 짧은 문구). 실패해도 앱 다른 기능을 막지 않는다.
- 메모리 캐시 5분. 「새로고침」은 캐시를 건너뛴다.
- 서비스 파일: `src/main/services/news/nexon-notices.ts`(fetch 주입 가능하게: 테스트에서 가짜 fetch).

### IPC · preload

- `news:list-updates`(`{ refresh?: boolean }`) → `{ status: 'ok', notices, fetchedAt } | { status: 'no-key' } | { status: 'error', message }`.
- `news:open-official`(`url: string`) → 공식 페이지 창을 연다.
- 타입은 `src/shared/news.ts`. preload에 `listUpdateNotices`, `openOfficialPage`.

### 공식 페이지 창 (Electron 안)

- 허용 URL: `https://maplestory.nexon.com/` 아래만(공식 업데이트 목록 `https://maplestory.nexon.com/News/Update`와 각 공지 `url`). 그 밖의 URL은 거부한다.
- 메인 창을 부모로 하는 별도 `BrowserWindow` 하나를 재사용한다(이미 열려 있으면 그 창에서 `loadURL` 후 앞으로). `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, preload 없음.
- 그 창 안에서 `maplestory.nexon.com` 밖으로 가는 이동 · 새 창은 막고 기본 브라우저(`shell.openExternal`)로 연다(https만).

### 화면 (renderer)

- 사이드바 맨 아래 최상위 항목 「업데이트 및 소식」(icon `08`, view `news`, 경로 `/news`).
- 페이지 제목 「업데이트 및 소식」, 오른쪽에 「공식 업데이트 페이지」 버튼(창 열기)과 새로고침 아이콘 버튼.
- 목록은 **카드가 아니라 구분선 행**(사용자 선호): 날짜(YYYY-MM-DD) · 제목 · 행 끝 「공홈에서 보기」. 제목을 눌러도 공식 공지 창이 열린다.
- 상태 문구: 불러오는 중 / 키 없음(「NEXON_API_KEY가 설정되지 않았습니다」) / 실패(문구 + 다시 시도) / 0건.
- 공용 UI를 쓴다: `WorkspacePage`, `action-*` 버튼 클래스(`action-icon`, `action-secondary`), 모서리 `rounded-app`(UI.md 「모서리 · 공용 버튼 · 탭」).

## 검증 (구현 시)

- [x] 서비스: 정상 응답 변환 · 최신순, 키 없음, HTTP 오류, 시간 초과, 캐시와 새로고침(가짜 fetch 테스트)
- [x] URL 검사: 허용(`https://maplestory.nexon.com/News/Update`, 공지 url) · 거부(http, 다른 도메인, `maplestory.nexon.com.evil.com`)
- [x] 화면: 목록 행 · 상태 문구 · 버튼이 IPC를 부른다(renderer 테스트)
- [x] 실제 앱: 목록이 뜨고 공식 페이지 창이 Electron 안에서 열린다(Playwright 2026-12-25: 20행, 공식 업데이트 목록 → 공지 819로 같은 창 재사용)

자동 검증: vitest 555 통과(공지 13), typecheck · eslint · prettier · diff --check 통과.
