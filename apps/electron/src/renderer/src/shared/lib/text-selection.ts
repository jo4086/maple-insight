/**
 * 표 칸·패널 값은 드래그로 복사할 수 있다(main.css `td` user-select: text).
 * 글자를 드래그해 선택한 뒤 놓으면 click도 일어나므로, 클릭 가능한 행은 선택 중이면 동작하지 않는다.
 */
export function selectingText(): boolean {
  return !!window.getSelection()?.toString()
}
