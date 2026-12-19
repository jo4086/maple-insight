/**
 * 표 옆 패널 UI. 새 페이지도 이 부품을 쓰면 같은 모양이 된다(스타일: styles/components/panel.css, buffer-tabs.css).
 * - SidePanel + PanelBar(닫기·접기 줄) 또는 BufferTabs(탭이 쌓이는 줄) + ScrollJump(본문)
 * - CollapsedStrip: 접힌 패널 세로 줄
 * - usePanelSplit·panelColumns: 표 | 패널 폭 조절(손잡이 하나)
 */
export { BufferTabs, type BufferTab } from './BufferTabs'
export { CollapsedStrip, PanelBar, PanelSeparator, ScrollJump, SidePanel } from './panel-parts'
export { clampPanelWidth, panelColumns, usePanelSplit, type PanelLayout } from './panel-split'
