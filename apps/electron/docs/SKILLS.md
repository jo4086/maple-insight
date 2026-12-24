# 스킬 데이터 — 현재 상태

마지막 갱신: 2026-12-22

이 문서는 **지금 규칙과 화면**을 한 장에 모은다. 날짜별 요청·결정·검증은 `REQUESTS/` 각 문서에 기록으로 남아 있다. 두 문서가 다르면 **이 문서가 최신**이다.

## 화면

메뉴 `스킬 데이터` 아래 화면들. 모두 선택한 게임 버전(예: 1.2.421)의 원본 JSON을 읽고, 묶음·제외·메모·링크는 DB(`game_rule`)를 읽는다.

| 화면        | 경로            | 하는 일                                                                                                                                                                                                                                                           | 기록                                                                                                                                                           |
| ----------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 스킬 목록   | `/skill`        | 소속군 → 직업 선택 후 차수 탭(처음엔 빈 화면), 스킬 표(30개씩), 이미지 추출, 개별 숨기기/보이기, 상세 패널. 5차(강화·스킬·공용 코어)·6차(마스터리·스킬·강화 코어) 하위 탭, 0차 공용 스킬과 5차 공용 코어(에르다 노바 등)는 공용 스킬 페이지 링크, 5차·6차 결합 띠 | [skill-groups](./REQUESTS/skill-groups.md), [skill-list-zero-stage](./REQUESTS/skill-list-zero-stage.md)                                                       |
| 스킬 묶음   | `/skill-groups` | 탭: 후보 · 묶음 · 단독 · 제외 · 링크. 묶기, 구성 편집, 정보 보기·비교 보기, 메모                                                                                                                                                                                  | [skill-groups](./REQUESTS/skill-groups.md), [skill-group-members](./REQUESTS/skill-group-members.md), [skill-compare-panel](./REQUESTS/skill-compare-panel.md) |
| 5차 스킬    | `/skill/fifth`  | 탭: 공용 액티브·패시브 · 강화 코어 · 특수 코어 · 직업군 코어. 보기·정보 보기·비교·메모. 직업에 매이지 않은 코어 전체 표(결합은 스킬 목록). 미배정 후보 배정과 함께 「코어 점검」 한 페이지로 합칠 예정                                                            | [skill-core-tabs](./REQUESTS/skill-core-tabs.md)                                                                                                               |
| 6차 스킬    | `/skill/sixth`  | 탭: 공용 코어 · 강화 코어 · 병합 사본(직업별 6차는 스킬 목록 6차 탭으로, 2026-12-24)                                                                                                                                                                              | [skill-core-tabs](./REQUESTS/skill-core-tabs.md), [skill-bonds](./REQUESTS/skill-bonds.md)                                                                     |
| 링크 스킬   | `/skill/links`  | 링크 스킬 표와 탭 패널, 레벨별 링크용 설명과 전용 추가 효과                                                                                                                                                                                                       | [skill-links](./REQUESTS/skill-links.md)                                                                                                                       |
| 공용 스킬   | `/skill/common` | 전체 공용(정령의 축복 · 여제의 축복), 5차 공용(jobID 40000, 에르다 노바 ~ 쓸만한 미스틱 도어 + 에르다 퍼미에이션, 에르다 샤워 · 스파이더 인 미러 · 크레스트 오브 더 솔라는 직업마다 계수가 달라 제외). 4차 · 6차 공용은 비어 있음                                 | —                                                                                                                                                              |
| 스킬 에디터 | `/skill/editor` | 아직 빈 화면                                                                                                                                                                                                                                                      | —                                                                                                                                                              |

공통 부품(페이지 틀, 패널, 버퍼 탭)은 [UI.md](./UI.md), 성능(미리 읽기·가상화)은 [performance.md](./REQUESTS/performance.md).

## 용어와 현재 규칙

### 묶음 · 단독 · 후보 · 제외

| 용어      | 뜻                                                                                                 | 저장                                   |
| --------- | -------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 후보      | 원본에서 이름이 같은 스킬이 2개 이상 jobID에 있고 아직 묶이지 않은 것. 원본으로 매번 계산          | 저장 안 함                             |
| 묶음      | 같은 스킬로 확정한 skillID 모음(예: 「용사의 의지」). 이름 고치기·구성 넣기/빼기 가능              | `skill_groups`, `skill_group_members`  |
| 단독      | 구성 1개 묶음. 「묶지 않는다」고 확정한 스킬(약 790개). 해제하지 않고 그대로 둔다(2026-12-21 결정) | 위와 같음                              |
| 묶음 숨김 | 묶음 단위 숨김 = **계산에 쓰지 않음**(예: 이피션시). 스킬 목록에는 영향 없음                       | `skill_groups.hidden`, `hidden_reason` |
| 제외      | skillID 개별 숨김 = **인게임에서 안 보이는 이상한 스킬**. 스킬 목록의 숨김은 이것만 쓴다           | `hidden_skills`                        |

- **스킬 목록의 숨김 = 개별 제외 + 0차 규칙**(2026-12-20 변경). 그 전에는 묶음 숨김도 목록에서 숨겼다. [skill-groups](./REQUESTS/skill-groups.md)의 「숨긴 묶음의 구성 포함」 문장은 옛 규칙이다.
- 스킬 목록에서 묶음 구성을 숨기면 확인 후 묶음에서 빼고 제외한다. 보이기는 제외를 푼다.
- 「invisible 숨기기」는 숨김과 다른 축이다. 원본 `invisible = True`를 뺄지 고른다(처음엔 꺼짐).
- 이름 단위 제외 규칙은 없다. skillID가 버전이 바뀌어도 그대로라 skillID 제외가 다음 버전에도 이어진다.

### 0차 규칙 (스킬 목록)

0차 jobID는 여러 직업이 같이 쓴다. 각 직업의 0차에는 **자기 링크 스킬만** 보이고, 시그너스 「엘리멘탈 하모니」는 주스탯에 맞는 것, 「시그너스 블레스」는 계열에 맞는 것만 보인다. 나머지는 숨김으로 센다. 상세: [skill-list-zero-stage](./REQUESTS/skill-list-zero-stage.md).

### 링크 스킬

링크 하나 = 보유 직업 본인용(`owner`, 0차 jobID) + 넘겨받은 직업용(`receiver`, 800000 이상) + 합친 것(`merged`) + 더미(`dummy`). 모험가·시그너스·레지스탕스의 owner 변형은 링크 이름 묶음 하나로 묶었다. 상세: [skill-links](./REQUESTS/skill-links.md), DB: [REQ004 link-skills](../../../packages/database/db/docs/REQUESTS/REQ004/link-skills.md).

### 5차·6차 코어 jobID

| jobID            | 뜻                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| 40000            | 5차 공용. skillID의 jobID 다음 자리 0 패시브 · 1 액티브 · 4 강화 · 7 특수                                  |
| 40001~40005      | 5차 직업군 코어(전사·마법사·궁수·도적·해적)                                                                |
| 직업별 6차 jobID | 직업 DB에서 6차 단계인 jobID(예: 히어로 114)                                                               |
| 50000~5000x      | 6차 공용 코어. 50000의 4 = 6차 강화 코어                                                                   |
| 50006            | 6차 강화 병합 사본([jobID 50006](../../../packages/database/db/docs/REQUESTS/REQ004/sixth-enhancement.md)) |

상세: [REQ004 core-job-ids](../../../packages/database/db/docs/REQUESTS/REQ004/core-job-ids.md).

### 결합 (5차 강화 코어 · 6차 마스터리 코어)

함께 레벨이 오르는 스킬 관계. 대표 1개 + 구성. 지금은 **관계만** 보이고 레벨 연동 계산은 하지 않는다.

- 화면: 대표 아래 구성이 연달아 오고, 체크박스(5차·6차 화면은 skillID) 칸 왼쪽에 띠가 붙는다. 대표는 진한 띠, 구성은 옅은 띠, 대표 미정은 노란 띠. 띠에 마우스를 올리면 결합 정보가 나온다.
  - 6차: 스킬 목록(직업 6차 행).
  - 5차: 스킬 목록(직업 5차 = 강화 코어 6개)
  - 5차: 스킬 목록 5차 탭(jobID 40000 강화 코어).
- 데이터: **임시로 추론 결과 JSON**을 읽는다(`src/main/services/skill-bonds/versions/<버전>.json`, 1.2.419 · 1.2.421 · 1.2.422. 고른 버전 파일이 없으면 앞선 가장 가까운 버전). 5차 결합은 사용자 문서 `fifth/md/enhancement-core.md`의 코어 하나 = 결합 하나로 만든다. 모든 직업은 코어가 6개다(2026-12-22). DB 구조는 [초안](../../../packages/database/db/docs/REQUESTS/REQ004/skill-bonds.md)으로 검토 대기.
- 6차 대표 규칙과 렌 [쇄매 VI, 예인 VI]는 사용자가 데이터를 줄 때까지 보류.
- 상세·추론 방법: [skill-bonds](./REQUESTS/skill-bonds.md).

### 타입 (보류)

스킬 목록의 「타입」 칸은 비어 있다(`—`). 타입1(링크 · 직업전용 · 공용-전체 · 공용-소속군 · 공용-직업군), 액티브 유형(공격·소환·설치·버프·디버프), 패시브 유형(스탯·추가타·스킬 강화·스킬 오버라이드·사출기)은 사용자가 값을 정리한 뒤 진행한다. 소속군 = 모험가·시그너스 등, 직업군 = 전사·마법사 등.

## 데이터 위치

| 무엇                              | 어디                                                                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 게임 원본                         | `data/production/<버전>/json/ms_skill.json`, `ms_skillH`, `ms_skillCommon`, `ms_skillLevel`                                                               |
| 묶음 · 단독 · 묶음 숨김 · 이력    | DB `game_rule.skill_groups`, `skill_group_members`, `skill_group_revisions`                                                                               |
| 제외                              | DB `game_rule.hidden_skills`, `hidden_skill_revisions`                                                                                                    |
| 메모                              | DB `game_rule.skill_memos` (skillID별, 스킬 묶음·5차·6차 공유)                                                                                            |
| 링크 스킬                         | DB `game_rule.link_skills`, `link_skill_members` ← seed `data-admin/src/seed-link-skills-input.ts`                                                        |
| 비교 보기 목록                    | renderer `localStorage` `maple-insight-skill-compare`                                                                                                     |
| 결합                              | 임시 JSON(위). 추론 스크립트 `data-admin/src/infer-skill-bonds.ts`                                                                                        |
| 사용자 정리 코어 자료             | `packages/game-data/skill/src/fifth/md/enhancement-core.md`(5차 강화 코어 표, 결합 근거), `fifth/enhancement-core.ts`(예전 정리), `sixth/mastery-core.ts` |
| 직업(이름·차수 jobID·주스탯·계열) | DB `game_rule.job_classes` 외 (직업 데이터 화면)                                                                                                          |

DB 설계 문서: [REQ004 skill-groups](../../../packages/database/db/docs/REQUESTS/REQ004/skill-groups.md), [exclusion-rules](../../../packages/database/db/docs/REQUESTS/REQ004/exclusion-rules.md), [union-hyper-stat](../../../packages/database/db/docs/REQUESTS/REQ004/union-hyper-stat.md).

## 결정 대기

| 항목                                                   | 문서                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| 결합 DB 구조(테이블 2개, 대표 = position 0, seed 방식) | [REQ004 skill-bonds](../../../packages/database/db/docs/REQUESTS/REQ004/skill-bonds.md#결정-필요) |
| 5차 이름이 원본에 없는 결합의 skillID 대응             | [skill-bonds](./REQUESTS/skill-bonds.md#5차-이름-불일치-예시-2026-12-21)                          |
| 6차 대표 규칙, 렌 쇄매·예인 (사용자 데이터 대기)       | [skill-bonds](./REQUESTS/skill-bonds.md)                                                          |
| 타입 컬럼 값 (사용자 수작업 대기)                      | 위 「타입」                                                                                       |
| 그 밖의 미뤄 둔 것                                     | [REQUESTS 미뤄둔 작업](./REQUESTS/README.md#미뤄둔-작업)                                          |
