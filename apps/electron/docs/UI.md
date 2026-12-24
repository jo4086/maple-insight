# 화면 부품 규격 (renderer)

새 작업 화면은 아래 부품과 CSS 클래스를 쓴다. 같은 일을 하는 UI를 화면마다 다시 만들지 않는다(2026-12-19 사용자 결정).

패널 부품은 `shared/ui/panel`, 페이지 틀은 `shared/ui/page`, 스타일은 `styles/components/*.css`에 둔다.

2026-12-19 · skill-links 요청 4에서 옮김

## 페이지 틀 — `shared/ui/page`

| 부품            | 쓰임                                                              | 스타일                                          |
| --------------- | ----------------------------------------------------------------- | ----------------------------------------------- |
| `WorkspacePage` | 제목 줄(제목 · 페이지 탭 · 오른쪽 정보) + 화면 높이를 채우는 내용 | `styles/components/page.css` `.workspace-page*` |
| `PageTabs`      | 제목 옆 페이지 탭(후보·묶음…, 5차 스킬 구분 등)                   | `.page-tab`                                     |

- 표 위 도구 줄은 `.toolbar`, 검색·선택 입력은 `.field-input`.
- 목록 표는 `.data-table`(고정 열 폭, 칸 여백, 머리 줄 고정, 행 구분선). 폭은 `min-w-[…]`로 더한다.
- 행이 수백 개 넘고 행 높이가 일정한 표는 `shared/ui/table`의 `useVirtualRows`로 보이는 행만 그린다. 스크롤 요소에 `scrollRef`를 붙이고 tbody 앞뒤에 `VirtualPad`를 둔다(스킬 묶음 제외 탭, 5차·6차). 펼치면 높이가 바뀌는 표(묶음·후보·단독)는 아직 전부 그린다.

## 표 옆 패널 — `shared/ui/panel`

| 부품                           | 쓰임                                                                                                                                            | 스타일                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `SidePanel`                    | 옆 패널 틀. `split`을 주면 왼쪽에 폭 손잡이                                                                                                     | `panel.css` `.side-panel` |
| `PanelBar`                     | 패널 위 고정 줄(닫기·상세 정보·접기). 높이 `--panel-bar-height`(40px)                                                                           | `.panel-bar`              |
| `BufferTabs`                   | 탭이 쌓이는 패널 위 줄. 넘치면 ◀ ▶와 +N, 선택 탭 따라가기, 휠 가로 스크롤, 가운데 클릭 닫기. 오른쪽 끝 `actions`(접기 등 `.panel-bar-action`) | `buffer-tabs.css`         |
| `ScrollJump`                   | 패널 본문 스크롤. 맨 위·맨 아래가 가려지면 가운데 둥근 ↑·↓ 버튼                                                                                 | `.scroll-jump*`           |
| `CollapsedStrip`               | 접힌 패널의 32px 세로 줄(글자 한 자씩, 개수 배지)                                                                                               | `.collapsed-strip*`       |
| `usePanelSplit`·`panelColumns` | 표 \| 패널 손잡이 하나로 폭 조절. 펼친 두 칸은 같은 폭으로 함께 변한다                                                                          | —                         |

- **탭이 쌓이는 패널은 언제나 `BufferTabs`를 쓴다**(비교 보기, 링크 스킬).
- 패널 위 줄(PanelBar, BufferTabs)은 모두 같은 높이라 나란한 패널의 본문 시작 높이가 맞는다.

## 스킬 화면 전용 — `features/skills`

- `SkillInspectPanels`: 정보 보기 + 비교 보기 패널(스킬 묶음·5차·6차 스킬).
- `source/SkillSourcePanel`: 스킬 원본 섹션, `LevelStepper`(min < 레벨 > max, `.level-stepper`), `LevelText`(레벨 설명 계산·강조, `source/level-text.ts`).
- 펼친 행 안 구성 목록은 `.member-list`, 그 머리 줄 버튼 묶음은 `.row-actions`(`member-list.css`).

## 모서리 · 공용 버튼 · 탭(2026-12-25 사용자)

- 모서리는 거의 직각: 테마 토큰 `--radius-app: 3px` → `rounded-app`(`rounded-t-app`). 버튼 · 입력 · 탭 · 카드 · 배지 · 진행 막대 · 아바타 모두. `rounded-full`은 상태 점 · 알림 목록 점 · 스피너만. 새 코드에 `rounded-lg` 같은 다른 반지름을 쓰지 않는다.
- 버튼 클래스(`styles/components.css`): `action-primary` · `action-secondary` · `action-danger` · `action-warning` · `action-chip`(상단 바 작은 글자 버튼) · `action-icon`(테두리 아이콘 버튼, 크기는 `h-8 w-8`처럼 붙임, aria-label 필수) · `action-icon-ghost`(표 행 아이콘 버튼).
- 탭: 폴더형 `shared/ui/page` `PageTabs`(`size="sm"`은 스킬 목록 차수 탭), 밑줄형 `shared/ui/tabs` `UnderlineTabs`(직업 분류 · 직업 상세, ←/→/Home/End). 선택 상자는 아래 `Select`.

## 스킬 목록 코어 행 구분(2026-12-24 사용자)

- 코어 행(펼치기 · 접기): surface-2보다 한 단계 진한 회색 + 왼쪽 3px 녹색 막대.
- 펼친 코어 안의 행(`data-in-core`): 왼쪽 옅은 녹색 안내선, 스킬명 들여쓰기(`pl-7`), 코어 마지막 행 아래 진한 구분선.
- 번호(No.1 · No.2)는 쓰지 않는다: 필터 · 검색 · 쪽 넘김마다 바뀌고 순서만 말할 뿐 묶음 범위를 말하지 못한다.
- 관계 스킬은 스킬명 옆 「레벨 공유」 · 「전환」 표시(행 높이를 늘리지 않는 납작한 테두리 상자).
- 코어의 「구성 n개」는 사본 · 부속 · 관계 스킬을 세지 않는다(부속을 펼쳐도 그대로).

## 선택 상자(공용 `shared/ui/select`, 2026-12-24 사용자)

- 기본 `<select>` 대신 공용 `Select`를 쓴다(앱 전체 13곳 교체). 모서리 3px(거의 직각), 오른쪽 여백을 둔 채운 ▼(열리면 ▲), 목록은 앱 표면색 · 테두리 · 강조색(고른 항목 accent 배경, 비활성은 흐리게).
- 목록은 body에 fixed로 띄워 표 · 패널의 overflow에 잘리지 않고, 아래 공간이 모자라면 위로 연다. 키보드 ↑↓ · Home/End · Enter/Space · Esc · 글자 입력 찾기, 역할 combobox/listbox/option.
- 크기: sm 32px(표 안 · 머리글), md 36px(도구 줄), lg 40px(폼). 고정폭 글꼴이 필요한 값(버전 · 파일명)은 `mono`.
