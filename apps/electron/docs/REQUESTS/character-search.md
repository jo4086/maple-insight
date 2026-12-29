# 캐릭터 검색 · Open API 문서 탭

사용자 요청 2026-12-28.
- **캐릭터 검색:** 닉네임으로 넥슨 Open API를 조회하고, 받은 JSON 응답을 바로 저장한다. 히스토리에서 예전 조회를 찾아 다시 보고, JSON은 포맷팅해서 보여 준다.
- **API 문서:** 넥슨 Open API 메이플스토리 문서(`https://openapi.nexon.com/ko/game/maplestory/`)를 앱 안 탭에서 본다.
- **레이아웃:** 두 화면 모두 오른쪽 본문 전체를 쓴다.

시뮬레이터 작업에 쓸 실제 캐릭터 값(스탯, 장비, 스킬)을 모으는 용도다. 전투력 역추적, 상수 검증 등에 쓴다.

## 메뉴

- 새 최상위 그룹: **넥슨 Open API**
  - **캐릭터 검색:** `/nexon/character`
  - **API 문서:** `/nexon/docs`
- 두 화면 모두 본문 레이아웃은 `document`(오른쪽 전체 폭)다.

## 캐릭터 검색

### 조회
- **API 키:** `NEXON_API_KEY`를 쓴다. `nexon-notices.ts`처럼 `process.env`에서 읽는다.
  - 키가 없으면 「API 키가 없습니다」라고 표시한다.
  - 키 값은 화면, 로그, 저장 파일 어디에도 남기지 않는다.
- **조회 순서:**
  1. `GET /maplestory/v1/id?character_name=<닉네임>` → `ocid`
  2. 아래 엔드포인트를 차례로 부른다(`?ocid=`, `date` 없이 최신값).
- **캐릭터 엔드포인트(`/maplestory/v1/character/…`):**
  - `basic`, `popularity`, `stat`, `hyper-stat`, `propensity`, `ability`
  - `item-equipment`, `cashitem-equipment`, `symbol-equipment`, `set-effect`
  - `beauty-equipment`, `android-equipment`, `pet-equipment`
  - `link-skill`, `vmatrix`, `hexamatrix`, `hexamatrix-stat`, `dojang`, `other-stat`, `ring-reserve-skill-equipment`
  - `skill`: `character_skill_grade`를 `0`, `1`, `1.5`, `2`, `2.5`, `3`, `4`, `hyperpassive`, `hyperactive`, `5`, `6`로 하나씩 부른다
- **유니온 엔드포인트(`/maplestory/v1/user/…`):** `union`, `union-raider`, `union-artifact`, `union-champion`
  - 이 엔드포인트도 `?ocid=`로 부른다
- **호출 간격:** 개발 키 초당 호출 한도를 넘지 않게 호출 사이에 약 250ms를 둔다.
- **실패 처리:**
  - 하나가 실패해도 나머지는 계속 부른다
  - 실패한 응답은 상태 코드와 넥슨 오류 본문(`error.name`, `error.message`)을 그 항목에 기록한다
- **진행 표시:** `n/전체 엔드포인트 이름` 형식으로 보여 준다.
- **동시 실행:** 조회는 한 번에 하나만 한다.

### 저장
- **위치:** 앱 사용자 폴더 `<userData>/character-search/`
  - 저장소 밖이라 Git에 들어가지 않는다
  - 개인 캐릭터 데이터를 커밋하지 않기 위해서다
- **파일 이름:** `<YYYYMMDD-HHmmss>_<닉네임>.json`. 한 번 조회한 결과가 파일 하나다.
- **내용:**
  ```json
  {
    "characterName": "…",
    "ocid": "…",
    "fetchedAt": "ISO 시각",
    "responses": {
      "character/basic": { "status": 200, "data": {} },
      "character/skill?character_skill_grade=6": { "status": 200, "data": {} },
      "user/union": { "status": 400, "error": { "name": "…", "message": "…" } }
    }
  }
  ```
- **히스토리 요약:** 목록에는 저장 파일에서 닉네임, 조회 시각, 성공·실패 개수, `basic`의 월드·직업·레벨을 읽어 보인다. 파일 전체를 매번 화면으로 보내지 않는다.

### 화면
- **왼쪽 열(고정 폭):**
  - 닉네임 입력과 「조회」 단추
  - 진행 표시
  - **히스토리 목록:** 최신순. 위의 검색 칸으로 닉네임을 거른다
  - 히스토리 항목을 누르면 그 저장 결과를 연다
- **오른쪽(나머지 전체 폭):**
  - **위:** 캐릭터 요약(닉네임, 월드, 직업, 레벨, 조회 시각)
  - **엔드포인트 목록:** 왼쪽 세로 목록, 실패는 표시
  - **JSON 보기:** 고른 엔드포인트의 응답을 들여쓰기 2칸으로 포맷팅하고, 키·문자열·숫자·불리언·null을 색으로 구분한다. 「복사」 단추를 둔다
- **삭제:** 히스토리에서 지우는 기능은 이번 범위가 아니다.

## API 문서 탭

- `https://openapi.nexon.com/ko/game/maplestory/`를 본문 전체 크기의 `iframe`으로 띄운다.
  - 이 사이트는 `X-Frame-Options`가 없고 CSP는 report-only라서 iframe으로 열 수 있다(확인 2026-12-28)
- **renderer CSP:** `frame-src https://openapi.nexon.com`만 추가한다.
- **iframe sandbox:** 필요한 최소 권한만 준다(`allow-scripts allow-same-origin allow-popups allow-forms`).
- **새 창 링크:** 메인 창의 기존 새 창 처리 규칙을 따른다(외부 브라우저).
- **위쪽 줄:** 「외부 브라우저로 열기」 단추를 둔다.

## 범위 밖
- 조회 결과로 시뮬레이터 계산하기
- 여러 조회 비교
- 히스토리 삭제
- DB 저장

## 검증
- **단위:** 엔드포인트 목록·URL 만들기, 실패 항목 기록, 저장 파일 이름·요약 읽기, 요청 검증(닉네임 길이·문자)
- **화면:** 조회 → 진행 → 결과 JSON, 히스토리 검색 → 다시 열기, 문서 탭 iframe 주소
- **실제 조회:** 사용자 승인 뒤 한 캐릭터로 한 번 해 본다. 호출 수는 약 35회다.
- **상태:** 구현 · 자동 검증 (2026-12-28), 실제 조회 대기

### 보강 (사용자 요청 2026-12-29)

- `character/basic`이 실패하면 나머지 호출을 멈추고 저장하지 않는다. 실패 이유(HTTP 상태 · 넥슨 오류)를 왼쪽에 보인다
- 링 엔드포인트: 2026-03-19부터 `ring-exchange-skill-equipment` 대신 `ring-reserve-skill-equipment`
- 히스토리 항목마다 작은 ✕(기록 닫기): 저장 파일을 휴지통으로 보낸다(복원 가능). 보고 있던 기록이면 오른쪽도 비운다
- 히스토리 항목 오른쪽 아래 새로고침: 같은 닉네임을 다시 조회해 성공하면 이전 기록을 휴지통으로 보내 교체한다. 실패하면 이전 기록을 남긴다. 닉네임 입력으로 조회하면 교체하지 않고 기록이 하나 더 생긴다
- JSON 보기: 긴 문자열(이미지 링크 등)은 화면 폭에서 줄을 바꾼다
- JSON 검색: Ctrl+F 검색창, Enter / Shift+Enter로 다음 · 이전 일치, 엔드포인트를 넘어 이동

### 검증 기록 (2026-12-28)

- 자동: typecheck(node·web), eslint, vitest 89개 파일 597개 통과
- 앱(Playwright):
  - 가짜 조회 결과 파일로 히스토리 → 열기 → 엔드포인트 선택 → JSON 포맷팅 보기를 확인했다. 실패 항목은 「실패」로 표시된다
  - API 문서 iframe이 `https://openapi.nexon.com/ko/game/maplestory/`를 불러온다(제목 「NEXON Open API」)
  - 콘솔 오류 0
- 미확인: 실제 넥슨 API 조회(사용자 승인 대기)
