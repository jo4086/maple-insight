# Frontend 구조

## 폴더 규칙

```text
src/
  app/        앱 진입점과 Provider (React Query, Router)
  router/     라우트 정의(config.tsx)와 렌더링(index.ts)
  layouts/    라우트 단위 바깥 틀 (RootLayout, AdminLayout)
  pages/      라우트 하나당 페이지 하나. 도메인 기능을 조합만 한다
  domains/    도메인별 기능. 다른 도메인 내부 파일을 직접 import하지 않는다
    character/
      api/        API 호출, query key, 샘플 응답(mock/)
      hooks/      URL 상태, 조회, 장비 선택, 새로고침 제한
      model/      타입과 순수 함수 (등급, 능력치, 장비 슬롯 배치)
      components/ 영역별 UI (equipment, stat, symbol, set-effect, hexa, profile, search, section)
      layouts/    캐릭터 화면 배치 3종과 전환 도구
      index.ts    pages가 사용하는 공개 API
    auth/ file/
  shared/     도메인과 무관한 공용 코드 (api, ui, lib, config, types)
  styles/     main.css(진입) · theme.css(@theme 토큰) · components.css(@layer components) · utilities.css(@utility)
```

- 색상·글자 크기는 `styles/theme.css`의 토큰(`bg-app-surface`, `text-grade-unique` 등)으로만 쓴다.
- 반복되는 클래스 묶음은 `styles/components.css`에 둔다 (`panel`, `stat-row`, `action-primary` 등).
- JSX 컴포넌트는 화살표 함수, 일반 함수는 function 선언으로 작성한다 (`src/AGENTS.md`).

## 캐릭터 화면

- URL: `/character?nick=<닉네임>&layout=dashboard|hud|workspace`
- `?sample=1`: 백엔드 없이 `domains/character/api/mock/character-response.json`을 사용한다. 샘플은 별도 청크로 분리된다.
- 세 레이아웃(대시보드, 게임 HUD, 3분할)은 `CharacterSectionContent`의 같은 영역 컴포넌트를 공유하고 배치만 다르다. 현재는 비교용 테스트 단계다.
- 응답 타입은 `domains/character/model/types.ts`의 `CharacterResponse`다. `skill`은 back이 보내는 전직 차수별 배열 형식이다.

## 검증 명령

```bash
pnpm --filter @maple/contracts build   # 계약 타입 선언(dist/*.d.ts)이 없으면 먼저 실행
pnpm --filter maple-insight-frontend typecheck
pnpm --filter maple-insight-frontend lint
pnpm --filter maple-insight-frontend build
```
