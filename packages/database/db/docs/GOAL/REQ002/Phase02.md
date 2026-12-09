# REQ002-P02: 0차 스킬 규칙 스키마·repository·seed 구현

- **요구사항:** [`REQ002`](../../REQUIREMENTS/REQ002.md)
- **대상 명세:** [`REQ002-01`](../../SPEC/REQ002/zero-skill-rules.md)
- **상태와 의존성:** [`ROADMAP.md`](../../ROADMAP.md#req002-0차-스킬-주입-규칙)

## 구현 범위

- `game_rule` 스키마와 세 모델, CHECK·부분 unique를 포함한 additive migration 파일 작성
- `@maple/db/admin` repository: 조회, revision 기반 저장, 활성 전환, 이력 조회, 버전 검증
- 상수 세 개를 읽는 멱등 seed 함수와 `data-admin` 실행 진입점
- 허용 조건 키·lineage 키는 `@maple/data-skill`에서 export해 repository가 검증에 쓴다
- 단위 테스트: 상수 → seed 입력 변환(26개·56개), kind별 검증, revision 충돌, 버전 검증 분류

## 종료 조건

- AC01, AC03, AC04를 정적 검사와 테스트로 확인한다.
- AC02, AC05는 seed 입력과 검증 로직의 단위 테스트까지 확인한다. 실제 DB 확인은 P03이다.
- 실행한 검사 결과만 [`REVIEW.md`](../../REVIEW.md)에 기록한다.

## 수동 실행 경계

Migration 적용, 실제 seed 실행, `prisma db push`, reset은 이 Phase에 포함하지 않는다.
