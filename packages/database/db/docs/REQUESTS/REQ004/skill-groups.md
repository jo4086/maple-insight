# 스킬 묶음·숨김 설계 (REQ004 1단계)

상태: 설계 승인 (2026-12-15, 사용자). 요구사항: [REQ004](../../REQUIREMENTS/REQ004.md). migration 개발 DB 적용은 별도 승인.

## 데이터 관찰 (1.2.421)

- 스킬 11,385개, `invisible=True` 6,950개(61%, 설명 있는 실제 스킬도 섞임).
- 이름이 비어 있지 않고 2개 이상 jobID에 있는 이름: 468개, 스킬 2,714개.
  - 복사본 59개: skillID 끝 4자리가 모두 같다(`0001003`, `10001003`, …). 초보자 계열·탈것·이벤트, 대부분 숨김 대상.
  - 같은 공식 106개: `ms_skillCommon`까지 같다(용사의 의지, 정령의 축복, 시그너스 나이츠).
  - 공식 여러 종 303개: 이름만 같고 값이 다르다(메이플 용사 3종, 피지컬 트레이닝 11종).
- 공용 jobID `40000`~`40005`(5차), `50000`(6차)은 복사본이 없다. 사용 직업 연결은 2단계.

## DB (`game_rule`)

### `skill_groups`

| 열                        | 타입                  | 설명                                                                         |
| ------------------------- | --------------------- | ---------------------------------------------------------------------------- |
| `id`                      | bigint PK             |                                                                              |
| `key`                     | text unique           | 자동 키 `g` + 대표(가장 작은) skillID(예: `g1121000`). 생성 뒤 바뀌지 않는다 |
| `name`                    | text                  | 묶음 이름(기본은 스킬 이름)                                                  |
| `hidden`                  | boolean default false | 묶음 숨김                                                                    |
| `hidden_reason`           | text null             | 짧은 사유                                                                    |
| `note`                    | text null             |                                                                              |
| `revision`                | int default 1         | 동시 수정 방지                                                               |
| `created_at`·`updated_at` | timestamptz           |                                                                              |

### `skill_group_members`

| 열                    | 타입                                         | 설명                                                               |
| --------------------- | -------------------------------------------- | ------------------------------------------------------------------ |
| `group_id`            | bigint FK → `skill_groups` on delete cascade |                                                                    |
| `skill_id`            | text unique                                  | 숫자 문자열(`^[0-9]+$`, 앞자리 0 보존). 한 skillID는 묶음 하나에만 |
| `skill_name`·`job_id` | text                                         | 묶을 때의 이름·jobID(원본에서 사라져도 알아보기 위함)              |

### `hidden_skills`

묶이지 않은 스킬의 숨김. `skill_id` text PK, `skill_name`, `job_id`, `reason` null, 시각. 묶음에 속한 skillID는 넣지 않는다(묶음 숨김을 쓴다). 스킬이 나중에 묶이면 그 skillID의 `hidden_skills` 행을 같은 transaction에서 지우고, 숨김이었다면 묶음을 숨김으로 만든다.

### 이력

`skill_group_revisions`(`group_key`, `action`: `create`·`update`·`delete`·`hide`·`show`·`members`, `before`·`after` jsonb, `created_at`), `hidden_skill_revisions`(`skill_id`, `action`: `hide`·`show`, `before`·`after`, `created_at`). 기존 revision 테이블과 같은 방식, FK 없음.

game_data 버전별 스킬과 FK를 두지 않는다(버전 독립). 존재 확인은 Electron이 현재 버전 원본으로 한다.

## `@maple/db/admin`

- `listSkillGroups()`: 묶음과 구성, `listHiddenSkills()`
- `applySkillGroupChanges(changes)`: 한 transaction, 하나라도 실패하면 전부 되돌림.
  - `create: { name, members: { skillId, skillName, jobId }[] }[]` — 구성 1개 이상(1개는 「단독」 확정), 이미 다른 묶음에 있는 skillID 거부
  - `update: { key, expectedRevision, name?, note?, addMembers?, removeMembers? }[]` — 구성이 1개 이하가 되면 거부(해체는 delete)
  - `delete: { key, expectedRevision }[]`
  - `hideGroups`·`showGroups: { key, expectedRevision, reason? }[]`
  - `hideSkills: { skillId, skillName, jobId, reason? }[]`, `showSkills: string[]` — 묶음 소속 skillID 거부, 멱등
  - 결과: 바뀐 묶음(새 revision)과 changed·unchanged 수

## Electron

[스킬 묶음·숨김 요청](../../../../../../apps/electron/docs/REQUESTS/skill-groups.md). 반영 대기·미리보기 없이 누를 때 바로 DB에 쓰고 「되돌리기」를 띄운다(보이기·해체로 되돌릴 수 있고 이력이 남는다).

## 검증 계획

- 단위 테스트: 입력 검증, 중복 소속 거부, 멱등, revision 충돌, 묶을 때 hidden_skills 이동
- 임시 DB(`_scratch`): migration 전체 적용, apply·list·revision 확인
- 개발 DB: 사용자 승인 뒤 `migrate deploy`

## 후속 단계 개념

2단계(공용 스킬 분류)에서 묶음에 붙일 정보. 2026-12-15 사용자 설명 기준.

- 차수 탭: `0~4차`·`5차`·`6차`. 화면은 `공용 스킬 ─ 0~4차 · 5차 · 6차`와 `직업별 스킬` 두 탭.
- 사용 대상: `직업군 × 소속 + 포함 + 제외`. 직업군·소속은 직업 정보 DB(REQ003)를 쓴다. 예: 아르카나 오버라이드 = `마법사 × 모험가`, 메이플 용사 = `공통 × 공통`, 제외 제로.
- 바리에이션: 부모 → 자식 아코디언. 자식도 자기 사용 대상을 가진다. 관계 종류 `대체`(메이플 용사 → 시그너스 나이츠, 륀느의 축복(제로, 스킬 레벨 초월 불가로 15%))·`스토리 분기`(여제 시그너스의 축복 → 초월자 시그너스의 축복).
- 5차: 공용코어 → 공용 스킬, 강화코어·직업코어 → 직업별. 6차: 스킬·마스터리·강화코어 → 직업별, 공용코어는 전직업 공용·소속 공용이 있으나 계수가 직업마다 달라 묶음으로 공용에 두고 값은 직업별 skillID를 쓴다.
- 3단계: 액티브·패시브 등 시뮬레이션 속성.
