# Screenshots

스크린샷은 촬영 방식과 대상 애플리케이션 순서로 분류한다.

```text
screenshots/
  manual/
    electron/
  playwright/
    electron/
    frontend/
  reference/
    <출처>/
```

루트(`screenshots/`)에 바로 넣은 사용자 스크린샷은 에이전트가 내용을 보고 아래 폴더로 옮긴다(파일 이름은 그대로, 문서의 경로도 함께 고침).

- `manual/electron`: Electron 앱의 버튼 또는 `Ctrl+Shift+S`가 스크롤 전체 페이지를 저장한다. 전체 캡처를 지원하지 않는 환경에서는 `capturePage()`로 현재 viewport를 저장한다.
- `playwright/electron`: Electron Playwright 캡처 스크립트가 저장한다.
- `playwright/frontend`: 프론트엔드 Playwright 도입 시 사용한다.
- `reference/<출처>`: 외부 사이트·자료를 설계 참고용으로 찍은 이미지다. 예:
  - `reference/dwjeong/`: 너공마 스킬 딜레이 화면
  - `reference/maplestory/`: 인게임 화면(툴팁, 장비, 경매장 필터)
  - `reference/maplestory-web/`: 메이플스토리 홈페이지(가이드, 랭킹)
  - `reference/exp-tables/`: 외부 경험치 표(에픽 던전 효율표, 몬스터파크 경험치)

이미지 산출물은 Git에 커밋하지 않는다.
