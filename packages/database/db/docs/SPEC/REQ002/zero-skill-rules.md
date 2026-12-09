# REQ002-01 — 0차 스킬 주입 규칙 명세

- **요구사항:** [`REQ002`](../../REQUIREMENTS/REQ002.md)
- **결정 기록:** [`zero-skill-rules.md`](../../REQUESTS/REQ002/zero-skill-rules.md)

## 1. 스키마

새 PostgreSQL 스키마 `game_rule`에 둔다. `game_data`는 버전별 원본 데이터, `game_rule`은 사람이 관리하는 버전 독립 규칙이다. 실제 컬럼명·타입은 Prisma schema와 migration을 기준으로 한다.

### `game_rule.skill_injection_rules`

| 컬럼 | 타입 | Nullable | 계약 |
| --- | --- | --- | --- |
| `id` | BIGINT | NO | PK |
| `key` | TEXT | NO | unique. 상수의 `key`(예: `anima-spirit-affinity`) |
| `kind` | TEXT | NO | `commonZero` / `classZero` / `lineageZero` / `conditionalZero` |
| `classes` | TEXT[] | NO | 최종 직업명. 기본 `{}` |
| `lineages` | TEXT[] | NO | lineage 키(`anima`, `lef` 등). 기본 `{}` |
| `condition` | TEXT | YES | `conditionalZero`의 조건 키 |
| `note` | TEXT | YES | 메모 |
| `active` | BOOLEAN | NO | 비활성 규칙은 적용하지 않는다. 삭제 대신 쓴다 |
| `sort_order` | INT | NO | 표시·적용 순서 |
| `revision` | INT | NO | 1부터 시작. 수정마다 1 증가 |
| `created_at`, `updated_at` | TIMESTAMPTZ | NO | |

CHECK
- `kind = 'commonZero'` → `classes`, `lineages` 비어 있음, `condition` NULL
- `kind = 'classZero'` 또는 `'lineageZero'` → `classes`와 `lineages` 중 하나 이상 비어 있지 않음, `condition` NULL
  - kind는 분류 표시용이고 적용은 대상 목록으로 판단한다. 상수의 `cygnus-elemental`은 `lineageZero`이지만 `classes`(5개 직업)로 대상을 지정한다(2026-12-09 seed 변환에서 확인).
- `kind = 'conditionalZero'` → `condition` NOT NULL. `classes`·`lineages`는 대상 제한용으로 허용한다(예: 아스트라 인퓨전 → 데몬슬레이어·데몬어벤져)

### `game_rule.skill_injection_rule_skills`

| 컬럼 | 타입 | Nullable | 계약 |
| --- | --- | --- | --- |
| `id` | BIGINT | NO | PK |
| `rule_id` | BIGINT | NO | FK → rules, `ON DELETE CASCADE` |
| `match_by` | TEXT | NO | `skillId` / `skillName` |
| `skill_id` | TEXT | YES | `match_by = 'skillId'`이면 필수 |
| `skill_name` | TEXT | NO | 이름 매칭 키 또는 ID 매칭 항목의 확인용 이름 |
| `job_id` | TEXT | YES | 기대 0차 jobID. 버전 검증에 쓴다 |
| `note` | TEXT | YES | 상수의 `note` |
| `sort_order` | INT | NO | |

- 부분 unique: `(rule_id, skill_id) WHERE match_by = 'skillId'`, `(rule_id, skill_name) WHERE match_by = 'skillName'`
- `rawCommonZeroSkillNames` 6개는 `key = 'common-zero-names'`, `kind = 'commonZero'` 규칙 하나에 `match_by = 'skillName'` 항목 6개로 넣는다.

### `game_rule.skill_injection_rule_revisions`

| 컬럼 | 타입 | Nullable | 계약 |
| --- | --- | --- | --- |
| `id` | BIGINT | NO | PK |
| `rule_key` | TEXT | NO | 규칙이 바뀌어도 추적하도록 FK 대신 key를 저장 |
| `revision` | INT | NO | 변경 뒤 revision. `(rule_key, revision)` unique |
| `action` | TEXT | NO | `create` / `update` / `deactivate` / `activate` / `seed` |
| `before` | JSONB | YES | 변경 전 규칙+스킬 스냅숏. 생성이면 NULL |
| `after` | JSONB | NO | 변경 뒤 규칙+스킬 스냅숏 |
| `reason` | TEXT | YES | 변경 사유 |
| `created_at` | TIMESTAMPTZ | NO | |

## 2. Repository 동작 (`@maple/db/admin`)

- `listSkillInjectionRules({ includeInactive })`: 규칙과 스킬을 `sort_order` 순으로 반환한다.
- `saveSkillInjectionRule({ key, expectedRevision, rule, skills, reason })`
  - 하나의 transaction에서 규칙 행, 스킬 행 전체 교체, 이력 행 추가를 함께 처리한다.
  - `expectedRevision`이 현재 값과 다르면 아무것도 쓰지 않고 충돌 오류를 낸다. 새 규칙은 `expectedRevision = 0`이다.
  - `condition`은 코드가 제공하는 허용 조건 목록에 있어야 한다. `lineages`는 코드가 제공하는 lineage 키 목록에 있어야 한다.
- `setSkillInjectionRuleActive({ key, expectedRevision, active, reason })`: 비활성·재활성. 물리 삭제 API는 두지 않는다.
- `listSkillInjectionRuleRevisions({ key })`: 이력 조회.
- `validateSkillInjectionRules({ version })`: 읽기 전용. 아래 버전 검증 결과를 반환한다.

## 3. 버전 검증

선택한 버전의 `game_data.game_skills`와 대조해 항목마다 상태를 낸다. 저장을 막지 않고 경고로만 쓴다.

| 상태 | 조건 |
| --- | --- |
| `ok` | ID 항목: 스킬이 있고 `job_id`·이름이 같다. 이름 항목: 이름이 같은 스킬이 하나 이상 있다 |
| `missing` | ID 항목의 `skill_id`가 그 버전에 없다. 이름 항목과 일치하는 스킬이 없다 |
| `renamed` | ID는 있으나 이름이 다르다 |
| `jobMismatch` | ID는 있으나 `job_id`가 다르다 |

## 4. Seed

- 원천은 현재 상수 세 개뿐이다. 규칙 26개(상수 25 + 공통 이름 1), 스킬 항목 56개(ID 50 + 이름 6).
- `key` 기준으로 멱등이다. 없으면 만들고 `seed` 이력을 남긴다. 이미 있으면 덮어쓰지 않고 차이만 보고한다.
- 실제 DB 실행은 별도 승인 뒤에 한다.

## 5. 소비자 전환

- `@maple/data-skill`의 필터 함수가 규칙 목록을 인자로 받는 형태를 추가한다. 기존 상수 기반 함수 시그니처는 유지한다.
- generator는 DB 규칙으로 만든 결과와 상수로 만든 결과를 비교하는 검사 경로를 둔다. 동등성이 확인되고 사용자가 승인하면 DB 규칙을 기본값으로 바꾼다.

## 6. 인수 기준

- AC01: Migration 파일이 위 세 테이블, CHECK, 부분 unique를 만든다. 기존 스키마 객체를 바꾸지 않는다.
- AC02: Seed를 두 번 실행해도 행 수와 이력 수가 그대로다. 규칙 26개·항목 56개가 상수와 일치한다.
- AC03: revision이 다른 저장은 거부되고 아무 행도 바뀌지 않는다. 성공한 저장은 이력 행 하나를 남긴다.
- AC04: kind별 CHECK와 허용 조건·lineage 검증이 잘못된 입력을 거부한다.
- AC05: 1.2.419 기준 버전 검증이 각 상태를 올바르게 분류한다.
- AC06: 1.2.419에서 generator의 0차 결과가 DB 규칙과 상수 규칙에서 같다.
