# Database Review

## 2026-12-15: REQ003 정식 확정 3단계 개발 DB 적용

- 사용자 승인 뒤 `prisma migrate status`로 대기 migration이 `20261215000000_add_job_class_confirmation` 하나뿐임을 확인하고 `prisma migrate deploy`를 실행했다. 사후 `migrate status`는 최신 상태.
- 사후 확인(읽기 전용): taxonomy 직업 47 모두 확정, 앱 직업 1(레테, `app-<uuid>`, 영문명 `Lethe`) 미확정·활성. 이력 54행(`create` 48, `update` 6) 모두 `after.confirmed` 보유.
- seed는 다시 실행하지 않았다.

## 2026-12-15: REQ003 정식 확정 2단계 구현과 임시 DB 검증

설계: [job-class-confirmation.md](./REQUESTS/REQ003/job-class-confirmation.md). 개발 DB(`maple_ingestor`)에는 migration·seed를 적용하지 않았다.

- migration `20261215000000_add_job_class_confirmation`: `confirmed_at` 추가, taxonomy 행 `created_at`으로 보정, key CHECK 완화, taxonomy⇒확정·확정⇒임시 키 금지 CHECK, revision action에 `rename`·`confirm`·`unconfirm` 추가, 기존 이력 스냅샷에 `confirmed` 보정(`before`가 NULL이면 그대로).
- repository: `keyChanges`·`confirmations`, 적용 순서 키 변경 → 저장 → 확정·해제 → 내리기. 같은 batch의 모든 항목은 batch 전의 revision을 `expectedRevision`으로 쓴다. 기존 직업의 `source` 변경은 거부한다. 필수 정보 판정은 `getJobClassConfirmationMissing`으로 공개했다(Electron 4단계에서 재사용).
- seed: 새 taxonomy 행은 확정 상태로 넣고, 기존 행 비교에 확정 여부를 포함한다.
- 검증: `prisma validate`, db·data-admin typecheck, 단위 테스트 db 20개·data-admin seed 2개 통과, `@maple/db` build 뒤 Electron typecheck 통과, `git diff --check` 통과.
- 임시 DB: 같은 서버에 `maple_job_class_scratch`를 새로 만들어 전체 migration을 `migrate deploy`로 적용했고, `job-class.repo.scratch.test.ts` 4개 통과(키 변경 뒤 이력 `class_key` 이동, 확정 직업 내리기 거부, CHECK 제약 포함). 기존 행 보정 SQL은 Codex가 별도 로컬 인스턴스에서 확인했다. 임시 DB는 남겨 두었다.
- 남은 일: 3단계 개발 DB 적용(별도 승인), 4단계 Electron.

## 2026-12-11: REQ003-P03 개발 DB 적용

- 사용자가 직접 `prisma migrate deploy`(대기 migration은 `20261211000000_add_game_rule_job_class_metadata` 하나)와 `seed:job-classes` 2회를 실행했다. 2회째 결과는 직업 47·소속 9·종족 14 모두 `unchanged`, 충돌·미매칭 0.
- 사후 확인(읽기 전용): `migrate status` 최신, 직업 47·전직 284·주무기 연결 17·보조무기 연결 47·소속 9·종족 14·이력 47(모두 `create`, `before` NULL). 제논 `{thief,pirate}`. `equipment.weapon_types` 36·41행 변화 없음.

## 2026-12-11: REQ003-P02 직업 메타데이터 구현과 임시 DB 검증

개발 DB(`maple_ingestor`)에는 migration·seed를 적용하지 않았다. 같은 서버에 임시 DB `maple_job_class_scratch`를 만들어 전체 migration을 적용하고, 개발 DB의 `equipment.weapon_types` 77행(주무기 36, 보조무기 41)만 읽기 전용으로 복사해 검증했다.

- 설계 정정: 패키지 직업은 공용 전직 jobID(`000`, `100`, `200`, `300`, `400`, `500`, `1000`, `3000`, `3001`)를 함께 쓴다. jobID 전역 unique를 없애고 `(class_id, stage)`·`(class_id, job_id)` unique와 앱 직업 jobID 독점 검사(repository, advisory lock)로 바꿨다.
- `prisma validate`·`generate`, db·data-admin `tsc --noEmit`, `git diff --check` 통과.
- 단위 테스트(`node --import tsx --test --test-isolation=none`, 샌드박스에서 `tsx --test`는 IPC pipe 권한 오류): db REQ003 10개, data-admin seed 2개 통과.
- seed 1회: 소속 9, 종족 14, 직업 47, 전직 284, 주무기 연결 17, 보조무기 연결 47, 이력 47. 재실행은 모두 `unchanged`, 충돌·미매칭 0.
- 확인 표본: 제논 `thief`·레지스탕스·제네로이드·주스탯 STR·DEX·LUK, 데몬어벤져 혼혈 마족·HP, 렌 토끼 아니마, 마도서 → 아크메이지(불,독)·아크메이지(썬,콜)·비숍.
- `job-class.repo.scratch.test.ts`(임시 DB): 2개 통과(앱 직업 저장·수정·비활성과 이력, 공용 패키지 jobID 허용과 앱 jobID 독점).
- 직업군 정정(사용자 확인): 제논은 도적·해적이라 `class_group_key`를 `class_group_keys` 배열로 바꿨다. 임시 DB를 다시 만들어 전체 migration·seed 2회·scratch 테스트를 재실행했다(제논 `{thief,pirate}`, 전직 284, 2회째 모두 `unchanged`, scratch 2개 통과).
- 남은 사항: 소속·종족 key는 영문 소문자·하이픈만 허용한다(`friendsWorld` → `friends-world`). Electron `shared/job-races.ts`의 종족 중복은 P04에서 패키지 상수로 바꾼다.

## 2026-12-09: REQ002-P03 개발 DB 적용

- 사용자 요청으로 `prisma migrate status`에서 pending이 `20261209000000_add_game_rule_skill_injection_rules` 하나뿐임을 확인한 뒤 `prisma migrate deploy`를 실행했다. 새 `game_rule` 스키마만 추가하는 additive migration이라 별도 백업은 하지 않았다.
- `seed:skill-injection-rules` 1회 `inserted 26`, 재실행 `unchanged 26`. 규칙 26·항목 56·이력 26행. 사후 `migrate status`는 최신 상태.
- `1.2.419` 검증 결과는 임시 DB와 같다(`ok` 55, `renamed` 1: `100000263` 디바인 오라 → 디바인 포스).
- 사용자 확인(KMS 1.2.419 패치, 2026-09-17: 제로 [디바인 오라] → 디바인 포스 이름 변경)에 따라 상수를 `디바인 포스`로 고치고, 개발 DB는 `saveSkillInjectionRule`로 수정했다(`zero-identity` revision 1 → 2, 이력 `update`, 사유 기록). 재검증 결과 `1.2.419` 56개 모두 `ok`. `1.2.424`는 1.2.419 이전 데이터를 테스트용으로 이름만 바꾼 fixture라 `디바인 오라`가 남아 있다.

## 2026-12-09: REQ002-P02 0차 스킬 규칙 구현과 임시 DB 검증

개발 DB(`maple_ingestor`)에는 migration·seed를 적용하지 않았다. 같은 서버에 임시 DB `maple_rule_scratch`를 만들어 전체 migration을 적용하고, 개발 DB에서 `1.2.419`의 버전·직업 341·스킬 11,295행만 읽기 전용으로 복사해 검증했다.

### 통과

- `prisma validate`, `prisma migrate deploy`(임시 DB), `prisma migrate diff`: `game_rule` 테이블은 schema와 차이 없음. `game_data_versions.updated_at` 기본값 차이는 기존 항목이다.
- `@maple/db`, `@maple/data-admin`, `@maple/data-skill` typecheck·eslint 통과.
- `tsx --test src/admin/skill-injection-rule.repo.test.ts`: 5개 통과(입력 검증, transaction 미개시, 버전 분류).
- `tsx --test src/admin/skill-injection-rule.repo.scratch.test.ts`(임시 DB): 3개 통과(AC03 revision 충돌·이력, seed 멱등, AC01·AC04 CHECK·부분 unique). 개발 DB에서는 3개 모두 skip되는 것을 확인했다.
- `tsx --test src/seed-skill-injection-rules.test.ts`: 규칙 26개(common 1, class 16, lineage 3, conditional 6), 항목 56개(ID 50, 이름 6)와 상수 일치.
- AC02: 실제 seed 진입점을 임시 DB에서 두 번 실행. 1회 `inserted 26`, 2회 `unchanged 26`, 이력 26건 모두 `before` NULL.
- AC05: `1.2.419` 검증 56개 중 `ok` 55, `renamed` 1.

### 검증 중 발견해 고친 문제

- `match_by = 'skillId'`이고 `skill_id`가 NULL이면 정규식 CHECK가 NULL이 되어 통과했다. `skill_id IS NOT NULL`을 추가했다.
- 번들된 `@maple/db`에서 `Prisma.DbNull`이 `{}`로 저장되어 이력 CHECK에 걸렸다. 생성 이력은 `before`를 생략해 NULL로 둔다. 실패한 seed는 transaction으로 전부 롤백되었다(규칙 0행).
- 상수의 `cygnus-elemental`은 `lineageZero`이지만 `classes`로 대상을 지정한다. kind 제약을 "classes 또는 lineages 하나 이상"으로 완화하고 SPEC에 기록했다.

### 데이터 확인 필요

- `zero-identity`의 `100000263`: 상수 이름 `디바인 오라`, `1.2.419` 이름 `디바인 포스`. 구버전 fixture `1.2.424`에서는 `디바인 오라`이므로 패치로 이름이 바뀐 것으로 보인다(추론). seed는 상수를 그대로 넣었고 수정은 사용자 확인 뒤 편집으로 한다. → 해결: P03 기록 참조(사용자 확인 후 `디바인 포스`로 수정).

### 미실행

- 개발 DB migration 적용과 seed 실행(P03, 별도 승인), AC06 generator 동등성(P04).

## 2026-11-14: 스킬 레벨 읽기 조회 추가

- 기존 `GameSkillLevel` 모델에 대한 버전·스킬 ID 조건의 읽기 전용 조회를 `game-skill-query.repo.ts`에 추가했다. 레벨 오름차순으로 `level`, `levelDesc`만 반환하며 스키마·데이터는 변경하지 않았다.
- DB 패키지의 JS·타입 빌드와 Electron IPC 집중 테스트가 통과했다. 읽기 전용 실제 DB 조회에서 `1.2.419`의 `1121000` 레벨 1~32를 반환했다. 소비 측 요구사항은 [Electron REQ004](../../../../apps/electron/docs/REQUIREMENTS/REQ004.md)에서 관리한다.

## 2026-10-27: Weapon type 구현 검증

### 통과

- `pnpm --filter @maple/db exec prisma validate`: Prisma schema 유효.
- `pnpm --filter @maple/db run typecheck`: 통과.
- `pnpm --filter @maple/db run build`: JavaScript와 declaration build 통과.
- `pnpm --filter @maple/data-equipment run typecheck`: 공유 타입 검사 통과.
- `pnpm --filter @maple/data-equipment run build`: 공유 패키지 build 통과.
- `pnpm --filter @maple/data-admin exec tsc --noEmit`: 통과.
- `pnpm --filter @maple/data-admin run build:js`: `seed-weapon-types`를 포함한 JavaScript build 통과.
- `pnpm --filter @maple/db exec tsx --test src/admin/seed-weapon-types.repo.test.ts`: 3개 통과, 실패 0개. 입력 검증, 동일 행 skip, 충돌 시 write 전 중단을 확인했다.
- generator build 후 in-memory `createWeaponEquipmentJson()` 확인: 199개 item, 데스티니 세이버 기본 상수 `1.24`, 데스티니 튜너 `requiredClass` `아델`, 데스티니 세이버(히어로) 상수 `1.34`.
- [`20261027000000_add_weapon_types`](../prisma/migrations/20261027000000_add_weapon_types/migration.sql): `hero_weapon_constant`를 한손검·두손검·한손도끼·두손도끼로 제한하는 CHECK 확인.
- 작성한 [`REVIEW.md`](./REVIEW.md)와 당시 [`REQUESTS/weapon-types.md`](./REQUESTS/REQ001/weapon-types.md)를 별도 검사: trailing whitespace 없음.

### 실패와 미검증

- 저장소 전체 `git diff --check`: 실패. 생성된 [`index.d.ts`](../src/generated/prisma/index.d.ts)에 trailing whitespace가 남아 있다. 이 검토의 문서 소유 범위 밖이라 수정하지 않았다.
- [`builder.ts`](../../../game-data/equipment/src/information/weapon/builder.ts)의 `WeaponMetaInput`은 `requiredClass`를 허용하지 않는다. item-level per-item override 요구사항은 미구현이다.
- [`EquipmentItem`](../prisma/schema.prisma)에 `weapon_type_id`가 없다. 전역 타입 카탈로그와 item 상속·override 연결은 미구현이다.
- migration 적용과 `seed:weapon-types` 실행은 수행하지 않았다. seed dry run과 in-memory 생성 검증은 실제 DB seed가 아니다. 실제 DB 행은 검증하지 않았다.
- Migration 적용 승인과 seed 실행 승인은 별도이며 어느 승인도 완료됐다고 기록하지 않는다.

## 2026-11-02: REQ001-P01 설계 검토와 승인

### 설계 근거와 종료 조건

- 사용자가 [`ARCHITECTURE-weapon-types-proposal.md`](./ARCHITECTURE-weapon-types-proposal.md)의 연결·override·호환성 설계를 2026-11-02 승인했다.
- 승인 설계는 일곱 결정, [`REQ001-01`](./SPEC/weapon-types.md) 수용 조건 대응, 패키지별 책임, 기존 데이터 보존·실패 처리, migration 적용·seed 실행의 별도 승인 경계를 기록한다.
- `EquipmentItem.requiredClass` non-null JSON, 미구현 FK, 전역 `WeaponType` BigInt PK와 unique key, 정적 히어로 네 예외와 팔라딘 한손둔기 `1.24`를 소스에서 확인했다.
- 장비 seed가 transaction 안에서 `ensureGameDataVersion`, 버전별 `deleteMany`, 재생성을 수행하고 기존 ready 상태를 importing으로 바꿀 수 있음을 확인했다.
- 이 승인으로 P01의 문서화와 설계 승인 종료 조건을 충족했다. P02 구현과 검증은 현재 [`GOAL`](./GOAL/weapon-types.md)을 따른다.

### 실행과 데이터 경계

- 사용자 승인은 설계 승인 기록이며 migration 작성·적용, seed 실행 또는 DB 변경의 증거가 아니다.
- 문서와 소스만 검사했다. 실제 DB, 기존 행, migration 적용, seed 실행은 검사하지 않았다.
- 사용자 제공 최종 seed 데이터와 보조무기 최종 카탈로그의 범위·값은 미해결이다.
- Migration 적용 승인과 seed 실행 승인은 별도이며 어느 실행 승인도 완료됐다고 기록하지 않는다.

## 2026-11-02: REQ001-P02 구현 체크포인트

### 구현 확인

- `EquipmentItem`의 nullable `weaponTypeId` FK와 nullable `requiredClassOverride`, `ON DELETE RESTRICT` 제약을 [`20261102000000_link_equipment_weapon_types`](../prisma/migrations/20261102000000_link_equipment_weapon_types/migration.sql)에 추가했다.
- `game-data/equipment` 원천 override를 generator JSON과 DB 저장·버전 복사 경로까지 전달하고, 레거시 `requiredClass` 최종값을 유지했다.
- 읽기 resolver가 연결된 타입 기본값, 명시적 공용·완전 대체 override, FK 없는 기존 행의 레거시 fallback을 구분한다.
- 사용자 제공 최종 카탈로그가 없으므로 실제 FK 할당과 기존 행 backfill을 하지 않는다. 검증된 최종 카탈로그를 받은 뒤 `REQ001-P04`에서 수행한다.

### 현재 검증 근거

- Prisma Client generate와 `pnpm --filter @maple/db exec prisma validate`: 통과.
- DB 관련 테스트: 최종 집중 실행에서 28개 통과, 실패 0개. 기존 ready 버전의 재적재 차단, bundle 사전 확인, FK 미할당 상태를 포함한다.
- `@maple/db`, `@maple/data-equipment`, generator typecheck와 build: 통과.
- `@maple/data-equipment` override 테스트: 2개 통과.
- generator override 테스트: 격리된 임시 runtime 설정에서는 통과했다. 표준 호출은 declaration import path 해석 오류로 실패해 표준 경로 통과로 기록하지 않는다.

### 미완료와 실행 경계

- 기존 버전 보호, bundle 사전 확인, 버전 복사 보존을 단위 테스트로 확인했다. 실제 DB의 기존 행과 전체 import transaction 경계는 확인하지 못했다. 최종 카탈로그가 없어 FK 할당·backfill도 미구현이며 P02 종료 조건은 완료되지 않았다.
- Migration status/deploy, 실제 DB FK·제약 확인, FK assignment/backfill, seed는 실행하지 않았다.
- `prisma db push`, `prisma migrate reset`도 실행하지 않았다. 수동 migration은 [`db README`](../README.md#manual-migration-user-only)의 사용자 전용 절차를 따른다.
- P02 완료 또는 실제 DB 검증 완료를 주장하지 않으며 [`ROADMAP`](./ROADMAP.md)의 상태를 변경하지 않는다.

## 2026-11-03: 공격속도 소유권 사용자 정정

### 정정 내용

- 사용자는 공격속도를 직업 특성으로 정정하고 `equipment.weapon_types`에서 제거하도록 요청했다.
- 직업 설정 측 저장 구조나 구현 완료는 확인하지 않았으며 이 문서에서 주장하지 않는다.
- 2026-11-02 승인 설계와 P02 체크포인트는 당시 기록으로 보존하고, 현재 요구사항·명세·설계·GOAL·ROADMAP에 정정 범위를 반영했다.

### 구현과 실행 경계

- Prisma `WeaponType` 모델·생성된 client, seed 계약·입력, 공유 `WeaponTypeRecord`에서 공격속도를 제거했다. `EquipmentItem.weaponSpeed`와 직업 설정 구조는 변경하지 않았다.
- [`20261103000000_remove_weapon_type_attack_speed`](../prisma/migrations/20261103000000_remove_weapon_type_attack_speed/migration.sql)는 기존 CHECK를 공격속도 참조 없이 재작성한 뒤 컬럼을 삭제한다. 기존 값이 있으면 삭제되므로 적용 전 백업 확인이 필요하다.
- `20261102000000_link_equipment_weapon_types`와 공격속도 제거 migration은 파일만 작성했고 이 작업에서 적용하지 않았다. Weapon type seed, Migration status/deploy, `prisma db push`, `prisma migrate reset`도 실행하지 않았다.
- `prisma generate`와 `prisma validate`, weapon type seed 테스트 3개, equipment 타입 테스트 1개, db·equipment 타입 검사는 통과했다. Data-admin 타입 검사는 이전 db 빌드 산출물의 구 계약을 참조해 한 차례 실패했지만, 최신 db 빌드 후 재실행해 통과했다. DB build, Prisma validate, `git diff --check`도 통과했다. P02는 진행 중이다.

## 2026-11-03: 무기상수 예외 구조 사용자 정정

### 결정과 현재 산출물

- 사용자는 별도 테이블·boolean 없이 nullable `weapon_constant_overrides` JSONB 배열을 사용하도록 결정했다. 배열이 아닌 scalar pair는 한손둔기의 hero·paladin 두 항목을 표현할 수 없어 거부한다.
- 확정값은 한손검 기본 `1.24`, 샤이닝 로드 `1.2`, 에너지 소드 `1.3125`, hero 한손검·한손둔기 `1.34`, 두손검·두손둔기 `1.44`, paladin 한손둔기 `1.24`다.
- [`weapon-types.json`](../../../game-data/equipment/data/weapon-types.json)은 카르타를 포함한 36행이며 dedicated job ID를 지정하지 않는다. 기존 35종 정적 후보를 최종 원천으로 사용하지 않는다.
- Prisma schema와 [`20261104000000_replace_hero_weapon_constant_with_overrides`](../prisma/migrations/20261104000000_replace_hero_weapon_constant_with_overrides/migration.sql)가 작성되었다.

### 보존과 충돌 위험

- 교체 migration은 기존 non-null `hero_weapon_constant`를 `{jobId: "hero", weaponConstant: string}` 배열로 옮긴다. 과거 히어로 도끼 값도 삭제하지 않고 그대로 보존한다.
- 현재 36행 원천에는 히어로 도끼 override가 없다. Migration으로 보존한 기존 행과 seed 원천이 다르면 현재 동일 key 충돌 정책이 write 전에 거부한다.
- 기존 행을 갱신할지 legacy 값을 보존할지는 별도 사용자 확인이 필요하다. 자동 덮어쓰기나 seed 실행으로 결정하지 않는다.

### 실행 경계

- `20261104000000_replace_hero_weapon_constant_with_overrides`는 파일만 작성했고 적용하지 않았다. 기존 두 관련 migration도 적용하지 않았다.
- Migration status/deploy, 실제 DB 확인, weapon type seed, `prisma db push`, `prisma migrate reset`을 실행하지 않았다.
- Prisma generate·validate, `@maple/db` build, `@maple/data-admin` typecheck·build, `@maple/data-equipment` typecheck, 집중 테스트(DB 5개·입력 로더 3개·상수 resolver 1개), `git diff --check`가 통과했다. DB 테스트는 36행 JSON을 모의 트랜잭션으로 전부 검증했다. 정적 샤이닝 로드 상수도 확정값 `1.2`로 맞추고 별도 assertion·타입 검사를 통과했다.
- 실제 DB migration·seed 검증은 수행하지 않았다. P02·P03·P04 완료를 주장하지 않는다.

## 2026-11-03: 공격속도 소유권 재정정

### 현재 결정과 산출물

- 사용자는 앞선 공격속도 제거 결정을 다시 정정했다. 공격속도는 현재 `equipment.weapon_types`가 소유하며, 앞선 결정과 제거 migration은 날짜가 있는 이력으로 보존한다.
- [`weapon-types.json`](../../../game-data/equipment/data/weapon-types.json)은 카르타를 포함한 36행 각각에 사용자 제공 숫자 `attackSpeed`를 가진다.
- Prisma `WeaponType.attackSpeed`는 nullable `SmallInt`다. [`20261105000000_restore_weapon_type_attack_speed`](../prisma/migrations/20261105000000_restore_weapon_type_attack_speed/migration.sql)는 이전 제거 migration 뒤에 nullable 컬럼을 추가하고, 주무기는 `NULL` 또는 `1..8`, 보조무기는 `NULL`만 허용하도록 CHECK를 다시 작성한다.

### 데이터와 실행 경계

- 복원 migration은 기존 행의 공격속도를 채우지 않으므로 기존 행은 `NULL`을 유지한다. 같은 key의 기존 `NULL`과 36행 원천의 숫자는 현재 seed 비교에서 충돌하며 조용히 갱신되지 않는다.
- `prisma validate`, `@maple/db` build, `@maple/data-admin`·`@maple/data-equipment` typecheck, 집중 테스트(DB seed 5개·JSON loader 3개·무기상수 타입 1개), `git diff --check`가 통과했다. DB seed 모의 트랜잭션은 36행을 읽어 검증하고 공격속도만 다른 기존 행의 충돌을 확인했다.
- Migration status/deploy와 weapon type seed를 실행하지 않았다. 실제 DB 상태도 확인하지 않았다.
- P02는 진행 중이며 P03·P04는 대기다. 어느 Phase도 이번 정정으로 완료 처리하지 않는다.

## 2026-11-03: 최초 weapon type seed 실제 DB 실행

### Migration 상태와 실행 전 기준

- Read-only `pnpm --filter @maple/db exec prisma migrate status`는 exit `0`이었고 `localhost:5432`의 `maple_ingestor`, schema `app, equipment, game_data, ranking`에서 18개 migration이 모두 적용된 최신 상태를 보고했다.
- Migration은 사용자가 독립적으로 적용했다. Assistant는 `prisma migrate deploy`를 실행하지 않았다.
- 최초 실행 전 read-only count는 `0`이었다.

### 실패, 수정과 재실행

- 최초 seed 시도는 bundled `Prisma.DbNull`이 nullable JSON 필드에서 SQL `NULL` 대신 JSON `{}`로 직렬화되어 PostgreSQL `23514` CHECK 오류로 실패했다. Transaction은 rollback되었고 read-only count는 다시 `0`이었다.
- DB repository는 DB default가 없는 nullable JSON 필드를 omit해 SQL `NULL`을 저장하도록 수정되었다.
- 집중 테스트는 5개 통과, 실패 0개였고 typecheck도 통과했다.
- 사용자 승인 아래 `pnpm --filter @maple/data-admin run seed:weapon-types`를 다시 실행한 결과 exit `0`, `inserted: 36`, `skipped: 0`이었다.

### 실행 후 검증과 미검증

- Read-only 검증에서 36행 모두 unique `(category, normalized_part)`였고 part, 공격속도, 기본 decimal과 override pair가 원천 JSON과 일치했다.
- `weapon_constant_overrides IS NULL`은 32행이었다. 한손둔기 override는 hero `1.34`, paladin `1.24`였다.
- Seed 재실행의 멱등성, FK/backfill과 그 밖의 DB 불변식은 검증하지 않았다. P02·P03·P04 완료를 주장하지 않는다.

## 2026-11-03: 에너지 소드 직업군 정정

- 사용자 요청에 따라 `packages/game-data/equipment/data/weapon-types.json`의 에너지 소드 `classGroupKeys`를 `["thief", "pirate"]`로 변경했다. 카테고리는 `weapon` 그대로다.
- `localhost:5432/maple_ingestor`에서 수정 전 `(category, normalized_part) = (weapon, 에너지소드)`인 ID `18`의 직업군은 `["pirate"]`였다. 해당 ID와 원래 값이 일치하는 행 하나만 갱신했고 결과 `updated: 1`을 확인했다.
- 갱신 뒤 조회에서 ID `18`, 에너지 소드의 `availabilityMode = class_groups`, 직업군 `["thief", "pirate"]`를 확인했다. 전체 seed 재실행이나 migration은 수행하지 않았다.

## 2026-11-03: Equipment catalog 연결 구현 체크포인트

### 구현과 정적 검증

- 새 equipment seed는 정확한 primary weapon catalog ID를 연결하고 catalog에 없는 subweapon은 `NULL`로 유지한다. Write 전에 legacy availability를 검증하며 static dedicated weapon restriction은 명시적 override로 생성한다.
- 기존 ready 버전에만 제한적으로 적용하는 guarded backfill API를 추가했다. 기존 행에는 안전한 제한적 backfill이 필요하고 dedicated legacy 109개는 데이터 출처와 호환성이 확정될 때까지 유예한다.
- 집중 테스트는 seed 16개, backfill 5개, resolver 7개가 통과했고 equipment와 db typecheck가 통과했다. Fresh in-memory 생성 주무기 199개는 모두 catalog synthetic ID와 일치했다.
- 기존 generated JSON은 override가 없어 stale 상태다. Dedicated 데이터 출처와 기존 정적 계산 호환성 우려로 P05 소비자를 DB 경로로 전환하지 않았다.

### Read-only DB 확인

- 18개 migration은 모두 최신이고 `equipment.weapon_types`는 weapon 36행, subweapon 0행이다.
- Ready version `1.2.424`에는 weapon item 199개와 subweapon item 239개가 있으며 모두 FK `NULL`이다. 주무기 199개는 canonical single-group 90개와 dedicated legacy 109개이며, 199개 모두 required-class override가 SQL `NULL`이다.
- FK `ON DELETE RESTRICT`와 attack-speed·JSON CHECK의 존재와 validation 상태를 확인했다. 실제 item-catalog 연결은 없으므로 연결 결과를 검증했다고 주장하지 않는다.

### 미실행과 Phase 경계

- Guarded backfill과 weapon type seed 재실행은 실행하지 않았다. 기존 ready 버전의 equipment 재seed는 ID 보존 조건 때문에 수행하지 않는다. 실제 DB 연결과 109개 dedicated 행의 처리 방침은 별도 승인 전까지 남아 있다.
- P02~P04는 진행 중이고 P05는 대기다. 이 체크포인트로 어느 Phase도 완료 처리하지 않는다.

## 2026-11-03: 1.2.419 장비 import 검증 체크포인트

- 사용자는 `1.2.419` 장비 데이터가 `1.2.424`와 같음을 확인했다. 기존 production `1.2.419`는 release metadata 외 import 데이터가 비어 있었고, release date `2026-09-17`과 6개 JSON을 검증했다.
- 저장소 generated JSON이 아닌 fresh temporary generator 결과는 weapon 199, armor 139, accessory 869, subweapon 239로 총 1,446개였고 dedicated 명시적 override는 109개였다.
- 최초 승인 bundle은 `Unsupported equipment category: 기타`로 실패했다. Raw 6개·총 254,206개와 normalized 6개가 commit되고 equipment는 0개, 상태는 `failed`였다.
- Validator에 `기타`, `엠블렘/파워소스`를 포함하고 nullable `requiredClassOverride`가 없으면 `createMany` 입력에서 필드를 생략해 SQL `NULL`을 기록하도록 수정했다. 집중 테스트 18개, DB typecheck, 1,446개 입력 사전 검증이 통과했다.
- Partial data를 확인한 뒤 destructive 재실행 없이 기존 admin API `startImport`/`seedEquipment`/`complete`로 equipment만 수동 재개했고 exit `0`이었다.
- 최종 read-only 검증에서 production `1.2.419`는 `ready`, `releasedOn = 2026-09-17`이었다. Raw와 normalized 6개 count는 manifest 순서대로 각각 `341/11295/54181/9490/173665/5234`, equipment는 1,446개였다.
- Weapon 199개는 catalog FK와 전부 정확히 join되었고 SQL `NULL` override 90개, `requiredClass`와 일치하는 명시적 override 109개였다. Subweapon 239개는 catalog 부재로 FK `NULL`이었다.
- 버전 지정 조회에서 `1.2.419`의 일반 무기는 타입 기본값, 전용 무기는 명시적 override를 사용했고 `1.2.424`의 같은 두 아이템은 legacy 값을 사용했다. 기본 최신 ready 조회는 계속 `1.2.424`를 선택했다. 브라우저 검증은 수행하지 않았다.
- 기존 ready `1.2.424`와 FK 미연결 상태는 변경되지 않았다. `1.2.424` safe backfill은 미실행이고 seed 재실행은 미검증이며 P05 전체 소비자 경로는 확인하지 않았으므로 `REQ001` 전체를 완료 처리하지 않는다.

## 2026-11-04: 1.2.424 비활성화 검증

- 실행 전 `1.2.424`와 `1.2.419`는 모두 `ready`였다. `1.2.424`는 raw 파일 6개·레코드 245,358개, 정규화 테이블별 `333/10862/51921/9109/167503/5630`개, equipment 1,446개였다. `1.2.419`는 raw 파일 6개·레코드 254,206개, 정규화 테이블별 `341/11295/54181/9490/173665/5234`개, equipment 1,446개였다.
- 기존 공개 admin API `softDeleteGameDataVersion('1.2.424')`만 실행해 상태를 `deleted`로 변경했다. 물리 삭제, migration, seed, 다른 버전 변경은 수행하지 않았다.
- 실행 후 `1.2.424`는 `deleted`, `1.2.419`는 `ready`였다. 두 버전의 raw·정규화·equipment 수와 파일별 raw 수 및 equipment 카테고리별 수는 실행 전과 같았다.
- `ready` 조회 결과는 `1.2.419`만 포함했고 `1.2.424`의 `ready` 일치 결과는 없었다. 기본 최신 `ready` 버전과 기본 equipment 조회는 `1.2.419`를 선택했으며, `1.2.424`를 명시한 equipment 조회는 0개를 반환했다.
- 파일·GOAL·ROADMAP은 변경하지 않았으며 Phase 완료를 주장하지 않는다.

## 2026-11-04: Equipment repository mock 테스트 체크포인트

- 새 `equipment.repo.test.ts` mock repository 테스트는 기본 최신 `ready` 버전 조회 조건과 inherited·override·legacy mapping을 검증하며, 명시한 `deleted` 버전은 equipment query에서 제외됨을 검증한다.
- 집중 테스트는 2/2, exit `0`; `@maple/db` typecheck는 exit `0`; `git diff --check`는 exit `0`이었다.
- 테스트는 live DB나 app consumer가 아니라 `ready` 버전 resolution을 mock으로 검증한다. `1.2.424`가 `deleted`, `1.2.419`가 `ready`인 상태는 앞선 체크포인트에서 검증했다.
- DB write는 수행하지 않았다. GOAL·ROADMAP 완료 표시는 변경하지 않았으며 P02~P05는 미완료다.

## 2026-11-09: 보조무기 타입 소스 체크포인트

- 현재 `weapon-types.json` 후보는 주무기 36행과 보조무기 41행, 총 77행이다. 기존 36행 seed 실행·검증 기록은 당시 사실로 유지한다.
- 사용자 결정에 따라 `weapon_types` schema를 유지하고 보조무기에는 직업별 값을 넣지 않는다. 41행 모두 `availabilityMode: common` 필수 placeholder를 사용한다.
- 중복 파츠였던 `ballast`를 제거하고 canonical key `seonchu`로 통합했다. 아란·호영의 아이템별 `requiredClass` metadata는 유지된다.
- 직업 DB에 전용무기 관계를 구현하기 전까지 repository는 연결된 보조무기의 placeholder를 착용 권한으로 해석하지 않고 item의 기존 `requiredClass`로 fallback한다. 보조무기 원천 회귀 테스트 1개, 로더 테스트 3개, DB seed·장비 연결·조회 테스트 25개, 장비 패키지 build와 장비·DB·data-admin 타입 검사가 통과했다. 실제 DB와 Electron 동작은 검증하지 않았다.
- 이번 변경에서 migration·seed·backfill을 실행하지 않았고 기존 DB 행도 갱신하지 않았다. DB의 마지막 확인 상태는 주무기 36행·보조무기 0행이다. 실제 seed·backfill은 별도 승인이 필요하며 기존 ready 버전 equipment 재seed는 ID 보존상 안전하지 않다. 어느 Phase도 완료 처리하지 않는다.

## 2026-11-09: 기존 무기상수 Decimal seed 비교 보완

- 사용자 seed 실행은 기존 무기 행 비교 중 `Weapon type seed contains an invalid weaponConstant`로 중단됐다. 기존 `instanceof Prisma.Decimal` 판정을 `Prisma.Decimal.isDecimal`로 교체해 서로 다른 런타임의 Decimal을 수용하고, 문자열·Decimal 이외 입력 거부와 기존 정밀도 검증은 유지했다.
- `instanceof`가 실패하는 Decimal을 모사한 회귀 테스트에서 기존 행 skip과 신규 보조무기 insert를 모의 transaction으로 확인했다. seed 집중 테스트 6개와 DB 타입 검사가 통과했다. 실제 재실행은 하지 않았다.
- 읽기 전용 조회에서 DB에는 주무기 36행만 확인됐다. 이번 작업은 DB를 쓰지 않았고 실제 seed 성공은 미검증이다.

## 2026-12-15: REQ004 1단계 스킬 묶음·숨김 DB 자동 검증

- 구현(Codex, Claude 검토): `game_rule` 모델 5개(`skill_groups`·`skill_group_members`·`hidden_skills`·`skill_group_revisions`·`hidden_skill_revisions`), migration `20261216000000_add_skill_groups`, `@maple/db/admin/skill-group`(`listSkillGroups`·`listHiddenSkills`·`applySkillGroupChanges`, advisory lock + `expectedRevision`, 한 transaction).
- 세부 결정: 대표 skillID는 숫자 크기로 비교(앞자리 0 유지), 결과는 `{ groups, changed, unchanged }`, 같은 요청에서 한 묶음을 여러 번 바꾸면 최초 revision 기준, 개별 숨김을 묶음으로 옮길 때 첫 사유를 승계.
- `prisma validate`·`generate`, typecheck, lint, build, 단위 테스트 68개(신규 4), `git diff --check` 통과. 생성 client의 줄 끝 공백은 추가된 줄만 정리했다.
- 임시 DB(`maple_job_class_scratch`): `migrate deploy`로 새 migration 적용, scratch 테스트 skill-group 1·job-class 4·skill-injection 3 통과. `migrate diff`로 새 테이블이 schema와 일치함을 확인(남은 차이 `game_data_versions.updated_at` 기본값은 이번 변경 전부터 있다).
- 개발 DB 적용은 하지 않았다(별도 승인 대기). REQ004 GOAL·ROADMAP은 완료 처리하지 않는다.
- 2026-12-15 사용자 승인으로 개발 DB에 `migrate deploy` 적용. `migrate status` up to date, 새 테이블 5개 생성·빈 상태를 읽기 전용으로 확인했다.
- 이어서 `create`에 `hidden`·`hiddenReason`·`note`를 받고 목록에 `updatedAt`을 돌려주게 했다(「묶고 숨기기」 한 transaction). `updated_at`은 DB가 정한다. 단위 5개, 임시 DB scratch 1개, typecheck·lint·build 통과.

## REQ004 링크 스킬 관계 (2026-12-16)

- 사용자 확인 규칙: 0차 jobID 링크는 본인용, 80만번대는 넘겨받은 직업용. 상세는 [link-skills.md](REQUESTS/REQ004/link-skills.md).
- 묶음 정리: 링크 skillID 107개 중 묶여 있던 8개 묶음(하이브리드 로직·와일드 레이지·인텐시브 인썰트·노블레스·무아·강체·판단·커버넌트)을 해체하고 107개 모두 단독으로 저장(한 transaction). 해체 전 상태는 `~/archive/skill-groups-link-before-2026-12-16.json`과 `skill_group_revisions`에 남아 있다.
- 새 테이블 `game_rule.link_skills`·`link_skill_members`(migration `20261216100000_add_link_skills`, additive). repository `admin/link-skill.repo.ts`(검증·목록·멱등 seed, 이미 있는 링크는 덮어쓰지 않고 differing 보고).
- 검증: 단위 2개, data-admin seed 입력 테스트 1개(31개·107개, role 800000 기준). 임시 DB `maple_job_class_scratch`에 `migrate deploy`, `migrate diff`는 기존 `game_data_versions.updated_at` 차이만. seed 2회(31 inserted → 31 unchanged).
- 개발 DB: 사용자 승인으로 `migrate deploy` 후 `seed:link-skills` 2회(31 inserted → 31 unchanged). 링크 31·구성 107(본인용 48·링크용 59), `migrate status` 최신.

## REQ004 링크 스킬 합산·더미 역할 (2026-12-18)

- 사용자 확인: 모험가·시그너스·레지스탕스 공용 링크는 변형별 링크 레벨(receiver, 최대 3)을 합친 합산 skillID가 있고, 더미 4개(80004270·80003018·80004283·80003070)는 쓰이지 않는다. 상세는 [link-skills.md](REQUESTS/REQ004/link-skills.md).
- migration `20261218100000_link_skill_merged_dummy_roles`: role CHECK에 `merged`·`dummy` 추가(기존 행 그대로 유효).
- repository: 합산은 링크당 하나·변형 없음, 링크는 본인용과 (링크용 또는 합산)이 있어야 한다. `seedLinkSkills(input, { update: true })`(CLI `seed:link-skills -- --update`)는 확정 목록과 다른 링크의 구성을 교체한다. 기본은 여전히 보고만.
- 검증: 단위 3개, seed 입력 테스트(합산 7·더미 4·합산 변형 없음). 임시 DB에 `migrate deploy` 후 seed → 10 differing, `--update` → 10 updated, 다시 seed → 31 unchanged. 역할 owner 48·merged 7·receiver 48·dummy 4.
- 스킬 묶음 더미 정리(사용자 결정 「제외」): 개발 DB에서 더미 4개의 단독 묶음을 지우고 개별 숨김(사유 `제외`)으로 옮김(한 transaction, 변경 8). 이전 상태는 `~/archive/skill-groups-dummy-before-2026-12-18.json`과 revision 테이블.
- 개발 DB: 사용자 승인으로 `migrate deploy` 후 seed → 10 differing, `--update` → 10 updated, 다시 seed → 31 unchanged. 역할 owner 48·merged 7·receiver 48·dummy 4, `migrate status` 최신.

## REQ004 스킬 메모 (2026-12-18)

- 사용자 요청: 스킬 묶음 후보의 구성 행(invisible 옆)에 skillID별 메모를 직접 적는다.
- 새 테이블 `game_rule.skill_memos`(skill_id PK·숫자, memo 비어 있지 않음, updated_at), migration `20261218110000_add_skill_memos`(additive). 게임 버전과 무관하게 skillID에 붙는다.
- repository `admin/skill-memo.repo.ts`: `listSkillMemos`, `saveSkillMemo`(앞뒤 공백 제거, 200자 제한, 비우면 행 삭제).
- 검증: 단위 2개. 임시 DB에 `migrate deploy`, `migrate diff`는 기존 `game_data_versions.updated_at` 차이만.
- 개발 DB: 사용자 승인으로 `migrate deploy`(미적용은 이 migration 하나), `migrate status` 최신, 메모 목록 조회 0건 확인.

## REQ004 스킬 결합 DB 1단계 (2026-12-24)

- 개정안([skill-bonds.md](REQUESTS/REQ004/skill-bonds.md) 「개정안」)으로 모델 5개: `skill_bonds`(kind · title · icon_skill_ids · since/until), `skill_bond_members`, `skill_parts`, `job_fifth_skill_cores`, `skill_bond_revisions`. migration `20261224000000_add_skill_bonds`(additive, 손으로 쓴 SQL).
- repository `admin/skill-bond.repo.ts`: `validateSkillBondSeed`(열거값 · skillID · 버전 형식 · since < until · 중복), `listSkillBonds({ version })`(구간 필터), `seedSkillBonds(input, { update })`(한 transaction, 같으면 unchanged · 다르면 update일 때만 고침, 입력에 없는 행은 지우지 않음, 넣거나 고친 행마다 revision `seed`).
- seed 입력 `data-admin/src/seed-skill-bonds-input.ts`: 생성 JSON(1.2.419 · 1.2.421 · 1.2.422)을 연속 구간으로 묶는다. 결합 500(버전 구간 key `@1.2.422` 5개, 메카닉 리마스터), 문서 부속 23, 5차 스킬 코어 194(비숍 엔젤 오브 제미니 포함). 부속 · 5차 코어는 같은 key가 끊겼다 다시 나오면 오류(지금 입력은 없음).
- 검증: db typecheck · lint · build, data-admin tsc, 단위 3개(검사 실패 · 멱등 · update · revision, 메카닉 구간 · 제미니), `git diff --check`.
- 개발 DB(2026-12-24, 사용자 승인): `migrate status`로 미적용이 이 migration 하나인 것을 확인하고 `migrate deploy`. `migrate diff`는 기존 `game_data_versions.updated_at` 차이만. `seed:skill-bonds` → 결합 500 · 부속 23 · 5차 코어 194 inserted, 다시 실행 → 모두 unchanged. 행 수: 결합 500 · 구성 980 · revision 717, 버전 구간 key 5개(메카닉 `@1.2.422`). 임시 DB 검증은 건너뜀(추가만 하는 migration).

## REQ005 클라이언트 패치 기록 DB (2026-12-26)

- 설계 승인(사용자 2026-12-26): [client-releases.md](REQUESTS/REQ005/client-releases.md). 모델 2개 `game_data.client_releases`(PK server · version · minor), `client_release_notices`(PK notice_source · notice_id, FK → 패치 CASCADE). migration `20261226000000_add_client_releases`(additive, 손으로 쓴 SQL, CHECK 포함). 운영기간은 Prisma가 `daterange`를 지원하지 않아 `test_starts_on` · `test_ends_on`.
- Prisma client 재생성: 추가된 줄의 끝 공백만 제거(`git diff --check` 깨끗).
- 검증: `prisma validate`, db typecheck. 임시 DB(`maple_shadow_req005`, 검증 뒤 삭제)에 전체 migration을 `psql`로 순서대로 적용 → `migrate diff`는 기존 `game_data_versions.updated_at` 차이만. 제약: 짝 있는 테섭 행 성공, 본섭 행 운영기간 · 같은 서버 짝 · 버전 형식 `1.2` · 없는 패치 공지는 거부.
- 개발 DB(2026-12-26, 사용자 승인): `migrate deploy`(미적용은 이 migration 하나), `migrate status` 최신.
- seed: repository `admin/client-release.repo.ts`(`validateClientReleaseSeed` · `seedClientReleases` 빈 열만 채움 · 다른 값은 `differing`으로 보고 · 공지는 없는 것만 · `listClientReleases`), 단위 2개. data-admin `client-releases.ts` 단위 3개. `seed:client-releases` → 128 inserted · 공지 115, 다시 실행 → 128 unchanged · differing 0. 행: 본섭 59(짝 43) · 테섭 69(짝 52). 테섭 1.2.171~174 공지 · CDN 번호 불일치는 note로 남김(미확인).
- 기존 문제(이번 변경 아님): data-admin `tsc --noEmit`이 `infer-skill-bonds.ts:273` 타입 오류 1개를 낸다.

## REQ005 Electron 감지 · 기록 (2026-12-26)

- 입력 만들기를 data-admin에서 `db/src/admin/client-release-sources.ts`로 옮겨 `@maple/db/admin/client-release`(새 subpath)로 Electron과 같이 쓴다. db 단위 5개(입력 3 · repository 2).
- Electron: `client-release-watch.ts`(다음 CDN 파일 · 공지 → 새 패치만 기록), `useClientReleaseNotice`(알림 종). 단위 4개, 전체 572 통과, typecheck · eslint · prettier.
- 실제 앱(Playwright, 개발 DB): `checkClientReleases()` → `{ status: 'ok', added: [] }`(아직 본섭 1.2.423 · 테섭 1.2.210 없음), 경고 없음, 콘솔 오류 0, 행 128 · `updated_at` 그대로.
- 새 패치가 실제로 들어가는 경로는 단위 테스트로만 확인(다음 패치 때 실제 확인).
