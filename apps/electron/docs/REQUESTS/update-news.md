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

## 앱 안에서 공지 보기 (2026-12-25 추가)

사용자 요청: 「공홈에서 보기」 말고 앱 안에서도 공지를 본다.

- 데이터: `GET …/notice-update/detail?notice_id=` → `{ title, url, contents(HTML), date }`(본문 0.1~2MB). main에서 `createNoticeDetailService`가 받아 최근 10개를 기억한다. IPC `news:get-update-detail`, preload `getUpdateNoticeDetail`.
- 본문 고치기(`prepareContents`, main): 이미지 `http://file.nexon.com` → https, `http(s)` 링크는 `target="_blank"`(목차 `#…`는 그대로).
- 화면: 목록 행의 제목 · 「보기」 → 탭 안 본문 화면(「← 목록」 · 날짜 · 제목 · 「공홈에서 보기」). 본문은 `sandbox="allow-popups allow-popups-to-escape-sandbox"` iframe(`srcdoc`, 스크립트 없음), 흰 바탕. `<base href="about:srcdoc" target="_blank">`로 목차는 같은 문서 안에서 이동하고, 외부 링크는 새 창 → 메인 창 window open 처리로 기본 브라우저.
- CSP `img-src`에 `https://file.nexon.com`, `https://storage.nexon.com`(이미지가 여기로 넘어간다)을 더했다.

검증:

- [x] 서비스: 본문 변환(이미지 https · 외부 링크 새 창 · 목차 유지) · 기억, 잘못된 번호 · 키 없음 · 실패
- [x] 화면: 보기 · 제목으로 본문 열기, sandbox · srcdoc, 목록 복귀, 실패 다시 시도
- [x] 실제 앱(Playwright): 1.2.421 공지 본문 7만 자 · 이미지 표시, 목차 클릭 시 해당 위치로 이동, 콘솔 오류 0
- [ ] 본문 외부 링크가 기본 브라우저로 열리는지(사용자 확인)

## 테섭 소식 (2026-12-26 추가)

사용자: 테섭은 Open API가 없으니 테스트월드 소식(`https://maplestory.nexon.com/Testworld/News/All`)을 직접 확인한다. 패치는 거의 목요일이다. 앱을 켤 때와 켜져 있는 동안 주기적으로 확인한다(개발 중에는 오래 켜져 있다).

- 화면: 「업데이트 및 소식」 제목 옆 페이지 탭 「본섭 / 테섭」. 테섭 목록 행(날짜 · 제목 · 보기 · 공홈에서 보기), 오른쪽 위 「테스트월드 소식」 버튼. 본문 보기는 본섭과 같은 `NewsDetail`(불러오기 함수만 다름).
- 데이터(`main/services/news/testworld-notices.ts`): 공식 홈페이지 HTML을 읽는다.
  - 목록: `<a href="/testworld/news/all/<번호>">…<span>제목</span>…<dd>2026.12.15</dd>`, 제목 앞 「수정」 표시는 뗀다. 5분 기억.
  - 본문: `<p class="qs_title">` 제목, 「작성 시간」 날짜, `<div class="new_board_con">` 안쪽(본섭 상세 API와 같은 형식) → `prepareContents`로 고친다. 최근 10개 기억.
  - 행을 하나도 못 읽으면 빈 목록 대신 「페이지 구조가 바뀌어 읽지 못했습니다」 오류.
- 주기 확인(`features/news/check-schedule.ts`): 한국 시간 목요일 30분, 그 밖 3시간. 켜진 탭의 목록을 조용히 다시 받고, 실패하면 보던 목록을 둔다.
- IPC `news:list-testworld` · `news:get-testworld-detail`, preload `listTestworldNotices` · `getTestworldNoticeDetail`.
- 새 패치 알림(종)과 패치 기록 저장: [REQ005 클라이언트 패치 기록](../../../../packages/database/db/docs/REQUESTS/REQ005/client-releases.md#electron-감지--기록--알림-2026-12-26)(2026-12-26 완료). 테섭 공지 이미지가 `file.nexon.com` · `storage.nexon.com` 밖에 있으면 CSP에 막힌다(확인한 공지에는 이미지가 없었다).

검증:

- [x] 서비스: 목록(「수정」 표시 제거 · 엔티티) · 본문(안쪽 div 깊이) · 구조 변경 오류 · HTTP 실패 · 시간 초과 · 기억
- [x] 주기: 목요일 KST 경계(00:00 · 23:59 · 금 00:00)
- [x] 화면: 탭 전환 시 목록 · 본문 · 공식 페이지 출처가 바뀜, 주기 확인(실패 시 목록 유지)
- [x] 실제 앱(Playwright 2026-12-26): 테섭 10행, 릴리즈 공지 본문 13만 자, 콘솔 오류 0
