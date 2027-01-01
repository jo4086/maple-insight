export const pct = (value: number) => value.toFixed(3) + '%'

/** 데이터 표의 표 모양(직각 테두리, 가운데 정렬, 숫자 폭 고정) */
export const tableClass =
  'w-full table-fixed border-collapse text-center text-small tabular-nums [&_td]:border [&_td]:border-app-border [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-app-border [&_th]:px-2 [&_th]:py-1.5'

/** 결과 레벨 · %. 레벨업하면 「Lv.281 2.345%」, 표 끝을 넘으면 초과분 */
export function resultText(
  level: number,
  result: { level: number; percent: number; overflow?: number }
): string {
  if (result.overflow) return `레벨업 (초과 ${pct(result.overflow)})`
  return result.level > level ? `Lv.${result.level} ${pct(result.percent)}` : pct(result.percent)
}
