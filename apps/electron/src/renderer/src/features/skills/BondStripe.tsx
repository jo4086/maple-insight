import type { BondMark } from './bond-model'

/** 체크박스 칸 왼쪽, 행 높이 가득한 띠. 대표는 진하게, 대표 미정은 경고색. */
export function BondStripe({ mark }: { mark?: BondMark }): React.JSX.Element | null {
  if (!mark) return null
  const pending = mark.bond.status === 'rep_pending'
  // 6차 부속(조건부로 보이는 invisible 스킬)은 결합과 헷갈리지 않게 주황.
  const color =
    mark.part || (mark.bond.kind === 'part' && mark.rep)
      ? mark.bond.kind === 'part' && mark.rep
        ? 'bg-[#f97316]'
        : 'bg-[#f97316]/45'
      : pending
        ? mark.rep
          ? 'bg-app-warning'
          : 'bg-app-warning/40'
        : mark.rep
          ? 'bg-app-accent'
          : 'bg-app-accent/40'
  return (
    <span
      data-bond-stripe={
        mark.part
          ? 'part'
          : (mark.bond.kind === 'part' ? 'part-' : '') + (mark.rep ? 'rep' : 'member')
      }
      aria-hidden="true"
      className={`absolute left-0 w-1 ${color} ${mark.first ? 'top-1 rounded-t' : 'top-0'} ${mark.last ? 'bottom-1 rounded-b' : 'bottom-0'}`}
    />
  )
}
