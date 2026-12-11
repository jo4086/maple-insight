# REQ003-P02: 직업 메타데이터 스키마·repository·seed 구현

- **요구사항:** [`REQ003`](../../REQUIREMENTS/REQ003.md)
- **설계와 결정:** [`REQUESTS/REQ003`](../../REQUESTS/REQ003/job-class-metadata.md)
- **상태와 의존성:** [`ROADMAP.md`](../../ROADMAP.md#req003-직업-메타데이터와-직업-무기-연결)

## 구현 범위

- `game_rule` 스키마에 `job_classes`, `job_class_advancements`, `job_class_weapons`, `job_affiliations`, `job_races`, `job_class_revisions`와 CHECK·unique·FK를 두는 additive migration 파일 작성
- 패키지 `game-data/class`에 종족 상수(D8)를 추가한다. 레테는 넣지 않는다
- `@maple/db/admin` repository: 직업 조회(전직·무기 포함), revision 기반 저장, 비활성 전환, 이력 조회, 소속·종족 추가, 새 무기 유형 추가(기존 weapon type 검증 재사용)
- Electron DB 반영이 쓸 한 transaction 반영 함수: 새 무기 유형 → 소속·종족 → 직업 생성·수정 → 전직·무기 연결 교체 → revision·이력. 하나라도 실패하면 전부 되돌린다
- 멱등 seed 함수와 `data-admin` 실행 진입점: 소속 9개, 종족 초기값, 패키지 직업 전체(표시명·직업군·소속·종족·스탯·전직 jobID), 보조무기 `requiredClassKeys` 기반 직업-무기 연결
- 단위 테스트: 상수 → seed 입력 변환, 검증, revision 충돌, transaction 되돌림

## 종료 조건

- 정적 검사, 단위 테스트, 임시 DB 통합 검증을 통과한다.
- 개발 DB에는 적용하지 않는다(P03).
- 실행한 검사 결과만 [`REVIEW.md`](../../REVIEW.md)에 기록한다.

## 수동 실행 경계

Migration 적용, 실제 seed 실행, `prisma db push`, reset은 이 Phase에 포함하지 않는다.
