# REQ003 설계 — 직업 정식 확정(잠금)

상태: 2단계 구현·임시 DB 검증 완료 (2026-12-15, [REVIEW](../../REVIEW.md)). 개발 DB migration 적용은 별도 사용자 승인 뒤에 한다.

흐름과 결정의 원문은 Electron [직업 정보 DB 연동 — 정식 확정](../../../../../../apps/electron/docs/REQUESTS/job-db-sync.md#정식-확정잠금-2026-12-14-사용자-결정-미구현)에 있다. 직업 목록의 원본이 DB라는 결정은 루트 [SPEC](../../../../../../SPEC.md#직업-데이터의-원본)에 있다.

## 목표

공식 패치로 추가된 직업을 `미분류 jobID → 올리기(초안) → 정보 채우기 → 확정(잠금)` 순서로 등록한다. 확정된 직업은 내릴 수 없다.

## 직업 이름 (2026-12-15 사용자 결정)

| 이름 | DB 열          | 입력 시점                      | 이후 변경        |
| ---- | -------------- | ------------------------------ | ---------------- |
| 한글 | `display_name` | 올리기 할 때                   | 언제든 수정 가능 |
| 영어 | `english_name` | 정보 채우기 단계               | 언제든 수정 가능 |
| Key  | `key`          | 정보 채우기 단계               | 확정하면 고정    |
| 원본 | (게임 데이터)  | 자동 (`game_jobs`의 직업 이름) | 수정 불가        |

- 영문명은 단어 첫 글자를 대문자로 쓰고 띄어 쓴다(예: `Dark Knight`, `Arch Mage (Fire, Poison)`). 형식 검사는 하지 않는다.
- Key는 소문자·숫자·하이픈(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)이다. 올리기 할 때는 임시 키 `app-<uuid>`를 받고, 사용자가 확정 전에 정한다.
- Key는 `job_class_revisions.class_key`가 참조하는 식별자라서 확정 뒤에는 바꾸지 않는다.

## 현재 상태 (2026-12-14 확인)

- 앱에서 올린 직업은 `job_classes.source = 'app'`, 키 `app-<uuid>`다(Electron `job-catalog.ts`가 생성). seed 직업은 `source = 'taxonomy'`다.
- `job_classes_key_check`가 앱 직업 키를 `app-<uuid>` 형식으로만 허용하므로 의미 있는 키를 붙일 수 없다.
- Electron 에디터에서 한글명과 원본명은 읽기 전용이고, Key는 보이지 않는다.
- 내리기(`deactivations`)는 `source = 'app'`이면 언제나 허용된다. Electron은 같은 조건으로 내리기 버튼과 잠금 아이콘을 고른다.
- 정식인지 초안인지 나타내는 값은 없다. `source`는 출처라서 정식 여부와 뜻이 다르다.

## 스키마

`game_rule.job_classes`에 열 하나를 추가한다.

| 열             | 타입                     | 뜻                                      |
| -------------- | ------------------------ | --------------------------------------- |
| `confirmed_at` | `timestamptz(3)`, `NULL` | 정식 확정 시각. `NULL`이면 초안(미확정) |

- 불리언 대신 시각을 두는 이유: 언제 확정했는지 바로 보이고, 값이 있는지만으로 확정 여부를 판단할 수 있다.
- migration은 열을 추가하고, 기존 `source = 'taxonomy'` 행을 `confirmed_at = created_at`으로 채운다. 기존 `app` 행은 `NULL`(초안)로 둔다.
- `source = 'taxonomy'`이면서 `confirmed_at IS NULL`인 행은 허용하지 않는다(CHECK). seed 직업은 항상 정식이다.
- `job_classes_key_check`를 완화한다. `source`와 관계없이 키는 `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`이고, `app-<uuid>`는 이 형식에 이미 맞는다. 출처는 `source` 열이 구분한다. 키 중복은 기존 unique 제약이 막는다.
- 확정된 행은 키가 임시 형식(`app-<uuid>`)일 수 없다(CHECK).

## Repository (`@maple/db/admin`)

`JobClassChanges`에 확정 변경을 추가한다.

```ts
keyChanges?: { from: string; to: string; expectedRevision: number; reason?: string }[]
confirmations?: { key: string; confirmed: boolean; expectedRevision: number; reason?: string }[]
```

- 적용 순서: 키 변경 → 직업 저장 → 확정·해제 → 내리기. 키 변경 뒤의 항목은 새 키로 직업을 가리킨다.
- 키 변경은 미확정 앱 직업만 할 수 있다. `job_classes.key`와 그 직업의 `job_class_revisions.class_key`를 같은 transaction에서 바꾸고, revision을 1 올려 `action = 'rename'`으로 기록한다.
- 확정 검사는 저장 뒤의 상태로 한다. 정보를 채우는 일과 확정을 한 번에 반영할 수 있다.
- 확정 조건(필수 정보): 한글명, 영문명, 임시 형식이 아닌 Key, 4차(stage 4) jobID, 직업군 1개 이상, 소속, 주스탯 1개 이상. 하나라도 빠지면 `JobClassConfirmationError`로 batch 전체를 거부한다.
- 확정 해제는 `source = 'app'`인 직업만 할 수 있다.
- 내리기는 `source = 'app'`이면서 미확정인 직업만 할 수 있다. 같은 batch에서 해제와 내리기를 함께 보내면 해제가 먼저 적용된다.
- 확정·해제는 revision을 1 올리고 `job_class_revisions`에 `action = 'confirm' | 'unconfirm'`으로 기록한다. 스냅샷에는 `confirmed: boolean`을 넣는다.
- seed는 새 taxonomy 행을 `confirmed_at = now()`로 넣는다. 기존 행 비교(unchanged/differing)는 확정 여부도 함께 본다.

## Electron

- 로컬 카탈로그에 `pendingConfirmations: Record<classKey, boolean>`과 `pendingKeyChanges: Record<현재 키, 새 키>`를 추가한다. 다른 반영 대기 변경처럼 미리보기 → 확인 → 한 transaction으로 반영하고, 성공하면 비운다. 반영 성공 뒤 같은 직업의 다른 대기 항목(`pendingEdits` 등)은 새 키로 옮긴다.
- 아직 DB에 반영하지 않은 새 직업(로컬 `promotedClasses`)은 키 변경 대기 없이 로컬 키를 바로 바꾼다.
- 에디터의 「직업명」 묶음: 한글(입력), 영어(입력), 원본(글자), Key(확정 전 입력, 확정 뒤 글자). 임시 키에는 「앱에서 추가」 표시를 단다. jobID는 묶음 위에 따로 둔다.
- 정식 직업 표의 행 상태
  - 초안: 내리기 버튼, 확정 버튼. 확정 버튼은 필수 정보가 채워졌을 때만 열린다. 빠진 항목은 툴팁으로 보여 준다.
  - 정식: 잠금 아이콘. 앱 직업이면 확정 해제 동작을 둔다(확인 창).
- 확정 대기와 내리기 대기는 한 직업에 동시에 둘 수 없다.
- DB를 읽지 못하는 대체 경로(로컬 `promotedClasses`)에서는 확정할 수 없다. 확정은 DB 값이라 DB 연결이 필요하다.
- 필수 정보 판정은 Electron(버튼 활성화와 미리보기 오류)과 repository(최종 검사) 양쪽에서 한다.

## 단계

| 단계 | 내용                                                         | 승인               |
| ---- | ------------------------------------------------------------ | ------------------ |
| 1    | 이 설계 검토                                                 | 사용자 승인        |
| 2    | 스키마·migration 파일, repository, seed, 단위·임시 DB 테스트 | 1 뒤               |
| 3    | 개발 DB에 migration 적용                                     | 별도 사용자 승인   |
| 4    | Electron 카탈로그·미리보기·표 UI, 자동 테스트                | 3 뒤 (타입은 2 뒤) |
| 5    | native 확인: 레테의 키를 정하고 확정한 뒤 내리기가 잠기는지  | 사용자 확인        |

## 범위 밖

- 확정된 직업의 필드 편집 제한(편집은 계속 허용한다)
- 확정 이력 화면
