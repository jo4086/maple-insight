/**
 * 소식을 다시 확인할 간격. 메이플 본섭 · 테섭 패치는 거의 목요일(한국 시간)에 나온다(사용자, 2026-12-26).
 * 목요일에는 30분, 그 밖의 날은 3시간마다 확인한다. 앱은 보통 짧게 켜지지만 개발 중에는 오래 켜져 있다.
 */
export const THURSDAY_INTERVAL = 30 * 60_000
export const DEFAULT_INTERVAL = 3 * 60 * 60_000

export function nextCheckDelay(now: Date = new Date()): number {
  const kst = new Date(now.getTime() + 9 * 60 * 60_000)
  return kst.getUTCDay() === 4 ? THURSDAY_INTERVAL : DEFAULT_INTERVAL
}
