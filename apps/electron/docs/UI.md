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
