# 비교 화면 맥락 표시·스킬 묶음·원본 보기

상태: 1단계 구현·자동 검증 (native 확인 대기, 2026-12-15). 2·3단계 미구현. 우선순위 상.

## 배경

- 비교 결과의 `ms_skill`은 jobID만, `ms_skillH`·`ms_skillCommon`은 skillID만 있어서 누구의 무엇인지 알 수 없다(예: jobID `1412`가 나이트워커 4차인지 화면에서 알 수 없다).
- `ms_skillCommon`은 한 skillID에 항목(`commonName`)이 여러 줄이라 같은 스킬이 카드 여러 개로 흩어진다.
- 비교 없이 한 버전의 원본 JSON을 볼 화면이 없다.
- 오른쪽 「필터」 영역은 비어 있다.

## 결정 (2026-12-15 사용자 승인)

1. jobID·skillID 옆에 이름을 항상 보인다(툴팁이 아니라 표시). 누르면 오른쪽 패널에 관련 정보를 연다. 「필터」 영역은 이 패널로 바꾼다.
2. 같은 skillID를 가진 줄은 한 카드로 묶는다.
3. 한 버전의 파일을 보는 「원본 보기」를 둔다.
4. 비교·원본 보기 대상에서 `ms_skillLevel.json`을 뺀다(4개 파일). 레벨 값은 `ms_skill`·`ms_skillCommon`·`ms_skillH`로 알 수 있다. DB 등록에서는 계속 넣는다(스킬 정보의 「레벨별 스킬 정보」가 DB `game_skill_levels`를 읽는다).

## 단계

| 단계 | 내용                                              |
| ---- | ------------------------------------------------- |
| 1    | 이름 표시, 오른쪽 맥락 패널, 비교 파일 4개로 축소 |
| 2    | skillID 묶음 카드                                 |
| 3    | 원본 보기                                         |

## 1단계 — 이름 표시와 맥락 패널

### 이름을 찾는 곳

- 기준 버전과 비교 버전 각각의 로컬 JSON(`data/<환경>/<버전>/json/ms_job.json`, `ms_skill.json`). 레코드가 있는 쪽 버전의 이름을 쓰고, 양쪽 다 있으면 새 버전 이름을 쓴다(삭제 레코드는 이전 버전).
- 정식 직업 연결은 DB 직업 정보(`game_rule.job_classes`·전직 jobID)에서 찾는다. DB를 읽지 못하면 `ms_job` 이름만 보인다.

### 표시

- `"jobID": "1412"` 옆: 정식 직업에 연결된 jobID면 `나이트워커 · 4차`, 아니면 `<ms_job 이름> · 미분류`, 어디에도 없으면 `알 수 없는 jobID`.
- `"skillID": "14121004"` 옆: `쉐도우 스티치 · 나이트워커`(스킬 이름 · 그 스킬 jobID의 표시 이름). 스킬을 못 찾으면 `알 수 없는 skillID`.
- 표시는 JSON 본문 줄 안에 작은 글씨로 붙이고 누를 수 있다(키보드 포커스·Enter 가능).

### 오른쪽 맥락 패널

- jobID를 누르면: 정식 직업명(또는 미분류), 그 직업의 전직 jobID 목록과 각 `ms_job` 이름, 이 비교 결과에서 그 jobID 관련 변경 수(파일별), 「직업 정보 열기」.
- skillID를 누르면: 스킬 이름·jobID(직업 표시)·`maxLevel`, `ms_skillH` 설명(`h`), `ms_skillCommon` 항목 목록(기준·비교 버전 값), 「스킬 정보 열기」.
- 아무것도 고르지 않았을 때는 "jobID나 skillID를 누르면 관련 정보가 여기에 표시됩니다." 안내.

## 2단계 — skillID 묶음 카드

- `ms_skillCommon`: skillID로 묶어 한 카드에 `항목 | 기준 | 비교` 표. 바뀐 항목은 강조, 바뀌지 않은 항목은 접는다(펼치기 가능).
- 카드 변경 유형은 항목 유형들의 합이다. 왼쪽 개수는 "스킬 n개 · 항목 m개".
- `ms_skillH`·`ms_skill`은 skillID당 한 줄이라 지금 카드 그대로 둔다.

## 3단계 — 원본 보기

- 비교 화면 상단에 「비교 / 원본 보기」 전환. 원본 보기는 현재 버전의 4개 파일 중 하나를 1단계 이름 표시·2단계 묶음과 함께 보여 준다.
- 페이지 나눔과 검색(식별자·이름·값)을 둔다.

## 범위 밖

- 공식으로 레벨 값 계산(별도 요청 후보: `ms_skillH` 변수에 `ms_skillCommon` 공식을 넣어 x=레벨로 계산하고 `ms_skillLevel`과 맞춰 보는 검증)
- `ms_skillLevel` 비교

## REVIEW

### 1단계 자동 검증 (2026-12-15)

- 구현: main `services/diff/compare-context.ts`가 두 버전의 로컬 `ms_job`·`ms_skill`과 DB 정식 직업 연결로 이름을 찾고 버전쌍 단위로 캐시한다(IPC `raw-data-diff:context`, `window.api.readCompareContext`). 비교 대상은 4개 파일이고, 저장된 결과에 `ms_skillLevel`이 있어도 무시한다. 「필터」 영역은 「관련 정보」 패널로 바꿨다.
- 「직업 정보 열기」는 `/class?jobId=`로 이동하고 직업 정보 화면이 그 jobID를 선택한 채 열린다. 「스킬 정보 열기」는 해당 스킬을 고른다.
- 패널의 파일별 변경 수는 저장된 비교 결과로 세고, 저장되지 않은 파일은 `—`로 보인다.
- Claude 검토 수정: Codex가 보호 파일을 피하려고 만든 별도 preload 진입점(`bootstrap.ts`, `window.readCompareContext`)과 `electron.vite.config.ts` 변경을 걷어내고 기존 `window.api`로 합쳤다.
- 검증: `pnpm typecheck`, `pnpm test` 46파일·427개, 변경 파일 eslint·prettier, `pnpm build`, `git diff --check` 통과. Playwright 검증 스크립트는 4개 파일·「관련 정보」 기준으로 고쳤지만 실행하지 않았다.
- native 미확인: 실제 1.2.419 → 1.2.421 비교에서 이름 표시(예: `1412` → 나이트워커 · 4차)와 패널, 링크 이동.
