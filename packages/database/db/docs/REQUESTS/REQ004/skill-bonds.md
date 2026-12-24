# 스킬 결합 DB 구조

상태: **확정 (2026-12-23, 사용자)**. 다음 단계에서 마이그레이션·seed를 만든다. 흐름: [새 버전 스킬 반영](../../../../../../apps/electron/docs/REQUESTS/version-intake.md).

요청과 추론 결과: [apps/electron/docs/REQUESTS/skill-bonds.md](../../../../../../apps/electron/docs/REQUESTS/skill-bonds.md)

## 무엇을 저장하나

「결합」 = 한 코어로 함께 레벨이 오르는 스킬들(5차 강화 코어, 6차 마스터리 코어). 지금은 **관계만** 저장하고 레벨 계산은 하지 않는다.

- 결합 하나 = 대표 1개 + 구성 1개 이상. 화면에서는 대표 아래 구성이 연달아 오고 왼쪽에 띠가 붙는다.
- 같은 skillID가 직업마다 다른 결합에 들어갈 수 있다(5차 강화 코어는 jobID 40000 하나를 여러 직업이 같이 쓴다. 예: 「파이널 어택 강화」). 그래서 **skillID 하나 = 결합 하나로 묶지 않는다**(스킬 묶음 `skill_group_members.skill_id @unique`와 다른 점).
- 버전과 무관하게 skillID에 붙는다(스킬 묶음·링크 스킬과 같음).

## 테이블 (game_rule 스키마)

### `skill_bonds` — 결합

| 컬럼                       | 타입        | 설명                                                                                 |
| -------------------------- | ----------- | ------------------------------------------------------------------------------------ |
| `id`                       | bigint PK   |                                                                                      |
| `key`                      | text unique | `<차수>:<직업 key>:<대표 skillID>` 예: `sixth:hero:1141006`. 입력 파일과 맞추는 기준 |
| `tier`                     | text        | `fifth`(5차 강화 코어) · `sixth`(6차 마스터리 코어)                                  |
| `job_class_key`            | text        | 직업 DB `job_classes.key`(예: `hero`, `ren`). FK는 두지 않는다(직업 재seed와 독립)   |
| `status`                   | text        | `confirmed`(사용자 확정) · `inferred`(추론) · `rep_pending`(추론, 대표 미정)         |
| `note`                     | text?       | 메모(예: 「5차 이름 『오러 블레이드 강화』를 원본 『오라 블레이드 강화』로 대응」)   |
| `created_at`, `updated_at` | timestamptz |                                                                                      |

### `skill_bond_members` — 결합 구성

| 컬럼         | 타입      | 설명                                                 |
| ------------ | --------- | ---------------------------------------------------- |
| `bond_id`    | bigint FK | `skill_bonds.id`, 결합을 지우면 함께 지운다(cascade) |
| `skill_id`   | text      | 앞자리 0 보존                                        |
| `skill_name` | text      | 넣을 당시 이름(원본 이름이 바뀌어도 알아보게)        |
| `job_id`     | text      | 넣을 당시 jobID(5차 강화 코어는 40000)               |
| `position`   | int       | 0 = 대표, 1부터 구성 순서                            |

- PK `(bond_id, skill_id)`, unique `(bond_id, position)`, index `skill_id`(스킬 목록에서 skillID로 찾기).
- 대표를 `skill_bonds`에 따로 두지 않고 `position = 0`으로 둔다(대표를 바꿀 때 한 곳만 고친다).

### Prisma 초안

```prisma
/// INFO:
/// 함께 레벨링되는 스킬 결합(5차 강화 코어·6차 마스터리 코어). 대표는 position 0 구성이다.
model SkillBond {
  id          BigInt            @id @default(autoincrement())
  key         String            @unique
  tier        String
  jobClassKey String            @map("job_class_key")
  status      String
  note        String?
  createdAt   DateTime          @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt   DateTime          @updatedAt @map("updated_at") @db.Timestamptz(3)
  members     SkillBondMember[]

  @@index([tier, jobClassKey])
  @@map("skill_bonds")
  @@schema("game_rule")
}

model SkillBondMember {
  bondId    BigInt    @map("bond_id")
  skillId   String    @map("skill_id")
  skillName String    @map("skill_name")
  jobId     String    @map("job_id")
  position  Int
  bond      SkillBond @relation(fields: [bondId], references: [id], onDelete: Cascade)

  @@id([bondId, skillId])
  @@unique([bondId, position])
  @@index([skillId])
  @@map("skill_bond_members")
  @@schema("game_rule")
}
```

## 입력과 seed

- 입력 파일: `packages/database/data-admin/src/seed-skill-bonds-input.ts` (링크 스킬 `seed-link-skills-input.ts`와 같은 방식). 사람이 읽고 고치기 쉽게 직업 key·차수별로 이름과 skillID를 함께 적는다.

  ```ts
  { tier: 'sixth', job: 'hero', status: 'confirmed',
    members: [['1141006', '발할라 VI'], ['1141008', '인사이징 VI'], ['1140009', '파이널 어택 VI']] }
  ```

- seed: 링크 스킬 seed(`db/src/admin/link-skill.repo.ts`)처럼 key마다 새로 넣고, 이미 있는데 다르면 `--update`일 때만 고친다(한 트랜잭션). 입력에서 빠진 key를 지울지는 결정 3. 실행 전 검사:
  - 모든 skillID가 최신 버전 `ms_skill`에 있는지, 이름이 입력과 같은지(다르면 경고).
  - 한 결합 안에 같은 skillID 중복 없음, 구성 2개 이상.
  - 6차: 구성 jobID가 그 직업 6차 jobID인지. 5차: jobID 40000인지.
- 처음 입력은 추론 스크립트(`data-admin/src/infer-skill-bonds.ts`) 결과로 만들고(`inferred`·`rep_pending`), 사용자가 고친 결합만 `confirmed`로 바꾼다.
- 화면에서 결합을 고치는 기능은 이번 범위가 아니다(입력 파일 → seed). 필요해지면 스킬 묶음처럼 revision 테이블을 더한다.

## 지금 화면은 (DB 전)

DB 승인 전 띠 확인용으로 Electron이 추론 결과 JSON(`apps/electron/src/main/services/skill-bonds/inferred-bonds.json`)을 읽는다. 테이블이 생기면 같은 IPC(`listSkillBonds`)가 DB를 읽도록 바꾸고 JSON은 지운다.

## 결정 (2026-12-23, 사용자 확정)

1. 위 구조(대표 = position 0, skillID 중복 허용, 직업 FK 없음)로 한다.
2. `status`는 `confirmed` · `inferred` · `rep_pending` 3가지.
3. 입력에서 빠진 결합은 링크 스킬 seed처럼 지우지 않는다(지울 때는 따로 정한다).

## 후속 결정 필요

- 조건부 부속(invisible이지만 인게임에 보이는 스킬, 예: 히어로 파이널 블레이드 · 섀도어 암살 : 멸)의 저장 위치. 후보: `skill_bond_members`에 역할 열(`member` · `part`)을 더하거나 별도 테이블. 6차 스킬 코어의 부속은 결합이 아니라 부모 → 부속 관계다.
