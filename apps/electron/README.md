# Maple Insight Data Studio

CSV/JSON 변환, 게임 데이터 버전 비교, 장비·직업 데이터 관리와 DB 반영을 위한 관리자용 데스크톱 애플리케이션입니다.

## 데이터 변경 원칙

- renderer는 DB와 파일 시스템에 직접 접근하지 않습니다.
- CSV/JSON 원본은 변경하지 않고 별도 작업본을 생성합니다.
- DB 반영 전 validation, diff, dry-run, 사용자 승인을 거칩니다.
- 타입 생성 결과는 Git diff로 검토한 뒤 커밋합니다.

## 작업 우선순위

우선순위는 긴급도를 나타내며 완료 상태나 ROADMAP 의존성과는 별개입니다.

- **상**: 핵심 기능에 필수이거나 정상 동작 또는 데이터 안전을 막는 작업
- **중**: 개발 중 발견한 유용한 기능 또는 구조 작업이지만 현재 핵심 흐름에는 필요하지 않은 작업
- **하**: 핵심 흐름을 막지 않는 성능 최적화 또는 아키텍처 정리로, 원칙적으로 필수 로직 뒤에 진행하는 작업

아키텍처 작업은 복잡도가 커지기 전에 주기적으로 재검토해 우선순위를 높일 수 있습니다. 측정된 지연, 오류, 데이터 위험 또는 후속 작업 차단도 우선순위 상향 근거입니다.

## Project Setup

### Install

```bash
pnpm install
```

### Development

```bash
pnpm --filter @apps/electron dev
```

### Windows에서 개발 실행

WSL에서 `pnpm dev`를 실행하면 창이 WSLg로 떠서 느리다. 코드는 WSL에서 고치고, 실행은 Windows에 따로 clone한 저장소에서 한다. 변경을 push한 뒤 Windows에서 `git pull`한다. 아래는 Git Bash 기준이다.

```bash
mkdir -p /e/dev && cd /e/dev
git clone -c core.autocrlf=false https://github.com/jo4086/maple-insight
cd maple-insight
scripts/sync-env-from-wsl.sh
pnpm install
pnpm turbo run build --filter="@apps/electron^..."
dotnet build tools/maple-skill-extractor
cd apps/electron
export MAPLE_DATA_ROOT=//wsl.localhost/Ubuntu/home/rice/projects/maple_repo/data
pnpm dev
```

- `scripts/sync-env-from-wsl.sh`는 WSL 저장소의 `.env`를 같은 위치로 복사한다. 내용이 같은 파일은 건너뛰고, `--dry-run`으로 미리 볼 수 있다. WSL 쪽 `.env`를 바꾼 뒤에도 다시 실행한다.
- Prisma 생성 클라이언트에 Windows 엔진(`query_engine-windows.dll.node`)이 들어 있어 Windows에서 `prisma generate`를 하지 않는다. 생성 파일이 바뀌면 pull이 충돌한다.
- DB는 WSL의 PostgreSQL(`localhost:5432`)에 그대로 접속한다(`localhostForwarding`).
- `data/`는 git에 없으므로 `MAPLE_DATA_ROOT`로 WSL 폴더를 가리킨다. `export`는 그 터미널에서만 유지된다.
- pull 후 `pnpm-lock.yaml`이 바뀌었으면 `pnpm install`, 공용 패키지가 바뀌었으면 `pnpm turbo run build`, 추출기가 바뀌었으면 `dotnet build`를 다시 한다.

### Build

```bash
# For windows
pnpm --filter @apps/electron build:win

# For macOS
pnpm --filter @apps/electron build:mac

# For Linux
pnpm --filter @apps/electron build:linux
```
