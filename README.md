# Maple Insight

메이플스토리 캐릭터 정보 조회와 게임 데이터 분석을 목표로 개발 중인 TypeScript 모노레포입니다. 현재 가장 집중하는 영역은 버전별 원본 데이터를 가져오고 검증·비교·편집하는 로컬 관리자 앱 **Maple Insight Data Studio**입니다. 공개 웹 서비스와 시뮬레이션은 이 데이터 기반과 별도로 단계적으로 개발합니다.

완성된 서비스가 아닌 진행 중인 프로젝트입니다. 아래의 구현 상태는 코드 존재만이 아니라 각 영역의 검증 기록을 기준으로 구분합니다.

## 해결하려는 문제

게임 데이터는 외부 API 응답, 버전별 정적 데이터, 직업·스킬 규칙, 캐릭터 이력이 서로 연결됩니다. 이 프로젝트에서는 데이터를 바로 화면이나 DB에 넣지 않고 역할별로 분리해 다룹니다.

- 외부 API 응답과 앱이 사용하는 계약을 별도 패키지로 관리합니다.
- 게임 데이터 원본을 보존하고, 검증 작업본·버전 비교 결과·편집 작업본을 구분합니다.
- 관리자 화면은 Electron Renderer에 두고, 파일·DB 접근은 Main과 제한된 Preload API를 거칩니다.
- 계산 규칙과 데이터 생성 로직을 앱에서 분리해 재사용합니다.

## 현재까지 구현한 내용

| 영역                | 구현 및 검증 상태                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data Studio         | 파일 가져오기, 변환, 검증 작업본, 버전별 원본 비교는 Phase 00~03 검증을 마쳤습니다. [단계 상태](./apps/electron/docs/GOAL/README.md)와 [검증 기록](./apps/electron/docs/REVIEW.md)을 참고하세요.                                                                                                                                                                                                                           |
| 직업·스킬 관리      | 직업 정보는 DB에서 읽고 미리보기·확인을 거쳐 반영합니다. 스킬은 목록·레벨 상세, 같은 이름 스킬 묶음과 숨김(1.2.422 원본 11,416개 중 1,354개 제외), 5차·6차 코어 점검, 링크 스킬, 강화 코어 결합, 스킬 이미지 추출을 구현했습니다. 대부분 자동 테스트와 WSL 개발 실행으로 검증했고, Windows 실행 확인은 남아 있습니다. 규칙과 용어는 [SKILLS.md](./apps/electron/docs/SKILLS.md)에 모읍니다. Phase 04 전체는 진행 중입니다. |
| 패치 감지·외부 도구 | 넥슨 CDN·Open API·테스트월드 공지로 본서버·테스트서버 패치를 감지해 DB에 기록하고(128건) 앱 알림으로 안내합니다. 외부 도구 WzComparerR2의 새 버전을 감지해 시험 빌드·결과 비교 후 교체하고(개발 실행에서만), 두 클라이언트의 스킬 변경 툴팁을 이미지로 만듭니다.                                                                                                                                                           |
| 웹·API·수집         | React 화면, Express API, Nexon API 응답 매핑, 랭킹에서 시작하는 수집기 구조가 있습니다. 닉네임 검색부터 장비·능력치 표시까지 로컬에서 실제 캐릭터로 동작을 확인했고, 캐릭터 화면 레이아웃은 개발 브랜치에서 개선 중입니다. 전체 수집 파이프라인은 아직 검증되지 않았습니다.                                                                                                                                                |
| 공통 패키지         | API 타입·공유 계약·게임 데이터·DB 접근·스탯 및 심볼 계산 로직을 분리했습니다. DB는 PostgreSQL 스키마 5개, 테이블 47개이며 마이그레이션은 승인 후 적용하고 seed는 여러 번 실행해도 결과가 같게 만듭니다.                                                                                                                                                                                                                    |

DB dry-run·승인 후 publish, publish된 버전 기반 생성, 완성된 캐릭터 이력과 보스 시뮬레이션은 후속 목표입니다. 현재 범위와 의존성은 [SPEC](./SPEC.md), [ROADMAP](./ROADMAP.md), [GOAL](./GOAL.md)에서 관리합니다.

## AI를 활용한 개발 워크플로

별도 저장소인 [codex-workspace](https://github.com/jo4086/codex-workspace)에서 Codex용 Skill과 Hook, 문서 작성·작업 범위 선택 규칙을 관리합니다. 이 프로젝트에서는 요구사항, 단계별 목표, 검증 결과를 앱별 문서에 남기고, 새 채팅의 에이전트가 관련 문서만 찾아 현재 범위와 다음 작업을 브리핑하도록 구성했습니다.

요구사항과 설계 방향을 직접 정하고 AI의 구현 결과를 검토·수정하며 검증 기록을 남기는 방식으로 개발합니다. 긴 대화 기록을 새 세션에 전달하는 부담을 줄이는 것이 목적이며, 토큰·시간 절감률은 별도로 측정하지 않았습니다.

## 저장소 구조

```text
apps/
  electron/   버전별 게임 데이터 관리자
  frontend/   캐릭터 검색·정보 화면
  back/       검색 API와 외부 API 연동
  ingestor/   랭킹·캐릭터 데이터 수집 작업
packages/
  api-types/  Nexon API 응답 타입
  contracts/  앱 간 공유 계약
  game-data/  게임 정적 데이터
  database/   Prisma 스키마와 DB 접근
  simulator/  계산·시뮬레이션 로직
  generator/  데이터 생성 로직
tools/
  maple-skill-extractor/  WZ 스킬 이미지 추출 CLI
  maple-tooltip-compare/  두 클라이언트의 스킬 변경 툴팁 PNG 생성 CLI
```

주요 기술은 TypeScript, React, Electron, Node.js, Express, Prisma, Vitest, pnpm workspace와 Turborepo입니다. 이미지 추출·툴팁 비교 도구는 C#과 .NET 8로 WzComparerR2 라이브러리를 사용합니다.

## 시작하기

```bash
pnpm install
pnpm --filter @apps/electron dev
```

Electron 앱의 테스트와 타입 검사는 다음 명령으로 실행합니다.

```bash
pnpm --filter @apps/electron test
pnpm --filter @apps/electron typecheck
```

일부 데이터 조회·가져오기 흐름에는 별도 DB와 원본 데이터가 필요합니다. 상세 설정과 제약은 [Electron README](./apps/electron/README.md), [스킬 이미지 추출기 README](./tools/maple-skill-extractor/README.md), [툴팁 비교 도구 README](./tools/maple-tooltip-compare/README.md)를 참고하세요. Windows 배포본은 `pnpm --filter @apps/electron build:win`으로 만들며 두 도구를 함께 넣습니다(설치 파일 확인은 남아 있음).

## 문서

- [기능 추가 기록](./docs/feature-history.md): 병합된 PR별로 추가된 기능을 날짜순 표로 정리
- [시스템 흐름도](./docs/system-overview/README.md): 구성도, 데이터 파이프라인, 스킬 걸러 내기, 자동 감지, DB 무결성을 한 장으로 정리한 HTML(버전별로 쌓음)
- [포트폴리오용 프로젝트 분석](./docs/portfolio/README.md): 아키텍처, 데이터 흐름, 앱·패키지, 구현 상태와 사례 구성 가이드
- [전체 명세](./SPEC.md) · [개발 순서](./ROADMAP.md) · [현재 목표](./GOAL.md)
- [Electron 요구사항](./apps/electron/docs/REQUIREMENTS/README.md) · [단계별 목표](./apps/electron/docs/GOAL/README.md) · [검증 기록](./apps/electron/docs/REVIEW.md)
- [기존 아키텍처 기록](./docs/Architecture.md) · [개발 일지](./docs/dev-log.md)
- [초기 개발 회고](./docs/Technical_Insights_on_Driving_a_Service_to_Completion%28korean%29.md) · [Nexon Open API 참고](./docs/nexon-maplestory-open-api.md)

## 라이선스

All rights reserved. 열람 목적으로만 공개하며, 허락 없이 사용·복제·수정·배포할 수 없습니다. 자세한 내용은 [LICENSE](./LICENSE)를 참고하세요.
