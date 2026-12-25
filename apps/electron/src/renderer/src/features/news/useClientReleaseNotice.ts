import { useEffect } from 'react'

import type { DetectedRelease } from '../../../../shared/news'
import type { PushNotification } from '../notifications/useNotifications'

import { nextCheckDelay } from './check-schedule'

/** 새로 기록한 패치 → 알림 종 내용 */
export function releaseNotice(release: DetectedRelease): PushNotification {
  const server = release.server === 'kms' ? '본섭' : '테섭'
  const version = release.version + (release.minor ? ` 마이너(${release.minor})` : '')
  const parts = [release.releasedOn ?? '날짜 미상']
  if (release.pairedVersion)
    parts.push(`짝: ${release.server === 'kms' ? '테섭' : '본섭'} ${release.pairedVersion}`)
  return {
    kind: 'info',
    title: `${server} ${version} 패치가 나왔습니다`,
    message: parts.join(' · '),
    action: { label: '소식 보기', view: 'news' }
  }
}

/**
 * 앱을 켤 때와 켜져 있는 동안 주기적으로(목요일 30분, 그 밖 3시간) 새 패치를 찾아 기록하고 알림 종으로 알린다(REQ005).
 * 실패는 세션에 한 번만 알린다(DB가 없을 때 계속 울리지 않게).
 */
export function useClientReleaseNotice(push: (notification: PushNotification) => void): void {
  useEffect(() => {
    let active = true
    let warned = false
    let timer: ReturnType<typeof setTimeout>
    const run = async (): Promise<void> => {
      const result = await window.api
        .checkClientReleases()
        .catch(() => ({ status: 'error' as const, message: '패치 기록을 확인하지 못했습니다.' }))
      if (!active) return
      if (result.status === 'ok') result.added.forEach((release) => push(releaseNotice(release)))
      else if (!warned) {
        warned = true
        push({ kind: 'warning', title: '새 패치 확인 실패', message: result.message })
      }
      timer = setTimeout(() => void run(), nextCheckDelay())
    }
    void run()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [push])
}
