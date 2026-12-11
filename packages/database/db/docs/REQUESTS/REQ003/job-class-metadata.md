# REQ003 설계 — 직업 메타데이터·직업-무기 연결

> **상태: 승인 (2026-12-11).** D1~D8은 아래 결정 기록대로 확정했다. 이 문서는 구현, migration 적용, seed 실행의 증거가 아니다.

요구사항: [`REQ003`](../../REQUIREMENTS/REQ003.md)

## 현재 상태 (2026-12-10 확인)

| 값                   | 지금 있는 곳                                                                        | DB                                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 직업 이름(버전별)    | `game_data.game_jobs`                                                               | 있음                                                                                                                    |
| 무기 유형            | `game-data/equipment/data/weapon-types.json` → seed                                 | `equipment.weapon_types` (2026-12-10 조회: 주무기 36행, 보조무기 41행. 개수는 JSON 77행과 같고 내용 대조는 하지 않았다) |
| 직업군·주스탯·부스탯 | `game-data/class/src/statMeta.ts` (직업군 기본 + 예외 직업)                         | 없음                                                                                                                    |
| 소속                 | `game-data/core/src/taxonomy/base.ts` `affiliationKeyMap` 9개(데몬 없음), `tree.ts` | 없음                                                                                                                    |
| 스킬 lineage         | `base.ts` `lineageKeyMap`(소속 9개 + `demon`), `class-skill-context.ts`             | `skill_injection_rules.lineages`(key 배열)만                                                                            |
| 종족                 | 없음. 사용자 제공 목록(아래)                                                        | 없음                                                                                                                    |
| 전직 jobID           | `generator/src/game-skill/job-id-map.ts` `finalClassJobIdMap`                       | 없음                                                                                                                    |
| 보조무기 전용 직업   | `game-data/equipment/src/rule/weapon/sub-weapon.ts` `requiredClassKeys` (작업 중)   | 없음                                                                                                                    |
| 영문명·편집한 값     | Electron 편집 작업본 `data/.edit-workbenches/...`                                   | 없음                                                                                                                    |
| 앱에서 올린 직업     | Electron `data/.job-catalog/catalog.json` `promotedClasses`                         | 없음                                                                                                                    |

## 제안 스키마 (`game_rule` 스키마)

`game_rule`은 REQ002 migration이 정의한 버전 무관 규칙 스키마다. 직업 메타데이터도 버전과 무관하므로 같은 곳에 둔다.

### `job_classes`

| 컬럼                       | 타입                         | 내용                                                                                                                  |
| -------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `id`                       | BigInt PK                    |                                                                                                                       |
| `key`                      | String unique                | taxonomy `FinalClassNameKey`(예: `hero`) 또는 앱에서 올린 직업 `app-<uuid>`                                           |
| `source`                   | String                       | `taxonomy` 또는 `app`                                                                                                 |
| `display_name`             | String                       | 최종 직업명(예: 히어로)                                                                                               |
| `english_name`             | String?                      |                                                                                                                       |
| `class_group_keys`         | String[]                     | `warrior`·`mage`·`archer`·`thief`·`pirate`. 제논처럼 둘 이상 가능(패키지 `tree.ts` 기준), 앱 직업은 비어 있을 수 있음 |
| `affiliation_key`          | FK? → `job_affiliations.key` | 소속                                                                                                                  |
| `race_key`                 | FK? → `job_races.key`        | 종족                                                                                                                  |
| `main_stats`               | String[]                     | `STR`·`DEX`·`INT`·`LUK`·`HP`. 제논처럼 여러 개 가능                                                                   |
| `sub_stats`                | String[]                     | 시프 계열처럼 두 개 가능, 데몬어벤져처럼 빈 값 가능                                                                   |
| `active`                   | Boolean                      | 내리기(앱 직업)는 삭제 대신 `false`                                                                                   |
| `revision`                 | Int                          | 낙관적 잠금                                                                                                           |
| `created_at`, `updated_at` | Timestamptz                  |                                                                                                                       |

### `job_class_advancements`

| 컬럼       | 타입                         | 내용                             |
| ---------- | ---------------------------- | -------------------------------- |
| `class_id` | FK → `job_classes` (CASCADE) |                                  |
| `job_id`   | String                       | 원본 jobID 문자열(앞자리 0 보존) |
| `stage`    | Decimal(3,1)                 | `0, 1, 1.5, 2, 2.5, 3, 4, 6`     |

- unique `(class_id, stage)`, unique `(class_id, job_id)`.
- jobID 전역 unique는 두지 않는다. 패키지 직업은 공용 전직 jobID를 함께 쓴다(2026-12-11 seed 입력 확인: `000` 초보자 15직업, `100`·`200`·`300`·`400`·`500` 1차, `1000`, `3000`, `3001` 등 9개 jobID, 39건).
- 앱 직업(`source = app`)은 다른 직업이 이미 쓰는 jobID를 쓸 수 없다. repository가 검사한다(Electron 카탈로그의 `already-classified`와 같다).
- 버전에 없는 jobID는 저장해도 그 버전에서는 무시한다. Electron 카탈로그와 같은 규칙이다.

### `job_class_weapons`

| 컬럼             | 타입                                     | 내용                                                           |
| ---------------- | ---------------------------------------- | -------------------------------------------------------------- |
| `class_id`       | FK → `job_classes` (CASCADE)             |                                                                |
| `weapon_type_id` | FK → `equipment.weapon_types` (RESTRICT) |                                                                |
| `slot`           | String                                   | `primary` 또는 `secondary`. 무기 유형 `category`와 맞아야 한다 |
| `sort_order`     | Int                                      | 화면 표시 순서                                                 |

- unique `(class_id, weapon_type_id)`.
- 무기 유형의 착용 가능 범위(`availability_mode`)와 별개로 "이 직업이 쓰는 무기"를 뜻한다.

### `job_affiliations`, `job_races`

두 표는 같은 구조다. `key`(String PK, 영문 소문자·하이픈), `label`(String unique, 표시명), `sort_order`(Int), `source`(`package`·`app`), `created_at`.

- 소속은 패키지 `affiliationKeyMap` 9개를 seed하고, Electron에서 새 소속(예: 레테의 `데몬`)을 추가한다.
- 종족은 스킬 lineage와 다른 개념이다. lineage는 0차 스킬 규칙 매칭 key로 그대로 두고(REQ002), 종족은 표시·필터용으로 따로 둔다.
- 삭제는 하지 않는다. 직업이 참조하는 항목은 FK RESTRICT로 막는다.

### 종족 초기값 (사용자 제공, 2026-12-10)

| 종족        | 직업                                                |
| ----------- | --------------------------------------------------- |
| 인간        | 아래에 없는 패키지 직업                             |
| 제네로이드  | 제논                                                |
| 정령        | 은월                                                |
| 엘프        | 메르세데스                                          |
| 불명        | 루미너스                                            |
| 혼혈 마족   | 데몬슬레이어, 데몬어벤져                            |
| 노바        | 노바 소속 4직업(카이저, 엔젤릭버스터, 카데나, 카인) |
| 초월자      | 제로                                                |
| 하이레프    | 아델, 칼리                                          |
| 우든레프    | 일리움                                              |
| 하프 스펙터 | 아크                                                |
| 토끼 아니마 | 렌                                                  |
| 양 아니마   | 라라                                                |
| 백호 아니마 | 호영                                                |

레테는 seed에서 제외한다. 아직 패키지에 정보가 없고, Electron의 "새 소속 추가"(`데몬`)·"새 종족 추가"(`마족`)와 올리기를 시험하는 데이터로 쓴다(2026-12-10 사용자 결정).

### `job_class_revisions`

REQ002 `skill_injection_rule_revisions`와 같은 구조다. `class_key`, `revision`, `action`(`create`·`update`·`deactivate`), `before`, `after`(직업·전직·무기 전체 스냅숏), `reason`, `created_at`. unique `(class_key, revision)`.

## Electron "DB 반영" 흐름

1. 편집 작업본의 대기 중 직업 기록과 카탈로그의 올린 직업을 모아 DB 현재 값과 비교한 미리보기를 만든다. 새 직업, 바뀐 필드, 추가·삭제 무기 연결, 새 무기 유형을 보여 준다.
2. 미리보기 hash와 직업별 기대 revision을 함께 보내 확인한다.
3. 한 transaction 안에서 새 무기 유형 추가 → 직업 생성·수정 → 전직·무기 연결 교체 → revision 증가·이력 기록을 한다. revision이 다르거나 검증이 하나라도 실패하면 전부 되돌린다.
4. 성공하면 작업본 기록에 반영 결과를 남긴다. 작업본 파일은 지우지 않는다.

새 무기 유형은 `seed-weapon-types.repo.ts`의 기존 검증(이용 범위 불변식, `(category, normalized_part)` unique)을 그대로 쓴다. Electron 입력 항목은 분류, 이름(part), 이용 범위(직업군 또는 jobID), 손 타입, 공격속도, 무기 상수다.

## Electron 로컬 카탈로그에서 옮길 것 (2026-12-10 기준)

DB 반영 전까지 Electron은 `data/.job-catalog/catalog.json`(schemaVersion 3)에 다음을 임시 저장한다. DB 반영 흐름은 이것을 아래 표로 옮긴다.

| 로컬 카탈로그                                       | DB                                                       |
| --------------------------------------------------- | -------------------------------------------------------- |
| `promotedClasses`(올린 직업, 기존 직업 편입 포함)   | `job_classes`(`source = app`)와 `job_class_advancements` |
| `customAffiliations`, `customRaces`                 | `job_affiliations`, `job_races`(`source = app`)          |
| `pendingWeaponTypes`, 작업본의 `pending:<key>` 무기 | `equipment.weapon_types` 새 행과 `job_class_weapons`     |
| `hiddenJobIds`                                      | 범위 밖(로컬 표시 설정으로 남긴다)                       |

보조무기의 직업 제한은 기존 규칙(`sub-weapon.ts` `requiredClassKeys`, 아이템별 `equipment_items.required_class`)을 그대로 따른다.

## seed (패키지 → DB, 멱등)

- `job_classes`: 최종 직업 key 전체. 표시명·직업군·소속은 taxonomy와 `tree.ts`, 스탯은 `statMeta.ts`(직업군 기본값, 예외 직업 우선). 영문명은 비운다.
- `job_affiliations`: `affiliationKeyMap`. `job_races`: 위 종족 초기값. 종족 원천은 패키지에 새 상수(예: `game-data/class/src/race.ts`)로 먼저 추가하고 그것을 seed한다.
- `job_class_advancements`: `finalClassJobIdMap`.
- `job_class_weapons`: 패키지에 직업별 무기 지정이 명시된 경우만 넣는다. 그 밖은 비워 두고 Electron에서 채운다.
- 이미 있는 행은 덮어쓰지 않고 차이를 충돌로 보고한다(REQ001·REQ002 seed와 같다).

## 결정 기록 (2026-12-11 사용자 승인)

| ID  | 질문                              | 제안                                                                                                                                                                                                                               |
| --- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | seed 뒤 기준                      | DB가 Electron 편집의 권위. 패키지 상수는 동등성 확인 전까지 유지                                                                                                                                                                   |
| D2  | 전직 jobID를 모든 직업에 저장할지 | 모두 저장. 앱에서 올린 직업과 같은 표로 다룬다                                                                                                                                                                                     |
| D3  | 보조무기 전용 직업 표현           | `job_class_weapons` 연결로만 표현하고, 무기 유형 이용 범위는 `common` 유지. `sub-weapon.ts` 작업이 끝나면 그것을 seed 원천으로 쓴다                                                                                                |
| D4  | 새 무기 유형 입력 항목            | 분류·이름·이용 범위·손 타입·공격속도·무기 상수. 주무기는 손 타입과 무기 상수가 필수이고, 보조무기는 둘 다 넣지 않는다(DB `weapon_types_primary_fields_check`와 같다). 직업별 무기 상수 예외(`weapon_constant_overrides`)는 범위 밖 |
| D5  | 반영 단위                         | 대기 중인 변경 전체를 한 번에. 직업별 부분 반영은 하지 않는다                                                                                                                                                                      |
| D6  | 앱 직업 내리기                    | 행 삭제 대신 `active = false`와 이력                                                                                                                                                                                               |
| D7  | 보조무기 41행 seed                | 해결: 2026-12-10 조회로 개발 DB에 이미 41행이 있음을 확인했다. 추가 seed는 필요 없다                                                                                                                                               |
| D8  | 종족 원천 위치                    | 패키지 `game-data/class`에 종족 상수를 추가해 seed 원천으로 쓴다. lineage와 합치지 않는다                                                                                                                                          |
