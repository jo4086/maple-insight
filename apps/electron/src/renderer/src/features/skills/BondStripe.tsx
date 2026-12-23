import type { BondMark } from './bond-model'

// 결합 띠: 대표 녹색 → 조건부 부속 주황 → 구성 옅은 녹색, 대표 미정은 경고색.
const TONE = { rep: 'bg-app-accent', part: 'bg-[#f97316]', member: 'bg-app-accent/40' } as const

const SLOPE = 7

/**
 * 체크박스 칸 왼쪽, 행 높이를 꽉 채우는 결합 띠. 묶음의 처음·끝은 사다리꼴로 비스듬히 깎아(위 \, 아래 /)
 * 묶음이 이어져도 경계가 보이게 한다(사용자 2026-12-23).
 */
export function BondStripe({ mark }: { mark?: BondMark }): React.JSX.Element | null {
  if (!mark) return null
  const color =
    mark.bond.status === 'rep_pending'
      ? mark.rep
        ? 'bg-app-warning'
        : 'bg-app-warning/40'
      : TONE[mark.tone ?? (mark.part ? 'part' : mark.rep ? 'rep' : 'member')]
  const { first, last } = mark
  return (
    <span
      data-bond-stripe={
        mark.copyOf
          ? 'copy'
          : mark.part
            ? 'part'
            : (mark.bond.kind === 'part' ? 'part-' : '') + (mark.rep ? 'rep' : 'member')
      }
      aria-hidden="true"
      className={`absolute inset-y-0 left-0 w-1 ${color}`}
      style={
        first || last
          ? {
              clipPath: `polygon(0 0, 100% ${first ? SLOPE : 0}px, 100% calc(100% - ${last ? SLOPE : 0}px), 0 100%)`
            }
          : undefined
      }
    />
  )
}
