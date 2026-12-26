import type { TooltipClient, TooltipRunProgress } from '../../../../shared/patch-tooltips'

export function suggestName(older?: TooltipClient, newer?: TooltipClient): string {
  return older && newer ? `${older.label}_vs_${newer.label}` : ''
}

export function progressText(progress: TooltipRunProgress): string {
  if (progress.phase === 'build') return '비교 도구를 빌드하는 중'
  if (progress.phase === 'load') return '두 클라이언트를 읽는 중'
  return progress.message
}
