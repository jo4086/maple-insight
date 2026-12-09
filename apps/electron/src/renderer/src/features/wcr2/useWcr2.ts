import { useCallback, useEffect, useRef, useState } from 'react'

import type { Wcr2Status, Wcr2UpdateProgress, Wcr2UpdateResult } from '../../../../shared/wcr2'
import { getErrorMessage } from '../../shared/lib/error-message'
import type { PushNotification } from '../notifications/useNotifications'

/** 앱을 켤 때 위컴알 릴리스를 한 번 확인하고, 새 버전이 있으면 알림을 띄운다. 업데이트도 여기서 실행한다. */
export function useWcr2(pushNotification: (notification: PushNotification) => void) {
  const [status, setStatus] = useState<Wcr2Status | null>(null)
  const [checkError, setCheckError] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)
  const [progress, setProgress] = useState<Wcr2UpdateProgress | null>(null)
  const [result, setResult] = useState<Wcr2UpdateResult | null>(null)
  const [updateError, setUpdateError] = useState('')
  const notifiedTag = useRef<string | null>(null)

  const refresh = useCallback(async (force = false): Promise<Wcr2Status | null> => {
    try {
      setCheckError('')
      const next = await window.api.getWcr2Status(force)
      setStatus(next)
      return next
    } catch (caught) {
      setCheckError(getErrorMessage(caught))
      return null
    }
  }, [])

  useEffect(() => {
    let active = true
    void refresh().then((next) => {
      if (!active || !next?.latest) return
      if (!next.extractorUpdateAvailable && !next.installUpdateAvailable) return
      if (notifiedTag.current === next.latest.tag) return
      notifiedTag.current = next.latest.tag
      pushNotification({
        kind: 'warning',
        title: `위컴알 ${next.latest.tag} 배포됨`,
        message: `설치 ${versionLabel(next.installedVersion)} · 추출기 ${versionLabel(next.extractorVersion)}. 새 버전으로 업데이트할 수 있습니다.`,
        action: { label: '업데이트 화면 열기', view: 'upload' }
      })
    })
    return () => {
      active = false
    }
  }, [pushNotification, refresh])

  const update = async (): Promise<void> => {
    if (isUpdating) return
    setIsUpdating(true)
    setProgress(null)
    setResult(null)
    setUpdateError('')
    const unsubscribe = window.api.onWcr2UpdateProgress(setProgress)
    try {
      const next = await window.api.updateWcr2()
      setResult(next)
      pushNotification({
        kind: next.identicalToPrevious === false ? 'warning' : 'success',
        title: `위컴알 ${next.tag} 업데이트 완료`,
        message: [`직업 ${next.summary.jobs} · 스킬 ${next.summary.skills}`, ...next.notes].join(
          ' / '
        )
      })
      await refresh(true)
    } catch (caught) {
      setUpdateError(getErrorMessage(caught))
    } finally {
      unsubscribe()
      setIsUpdating(false)
      setProgress(null)
    }
  }

  return { status, checkError, isUpdating, progress, result, updateError, refresh, update }
}

export function versionLabel(version: string | null): string {
  if (version === 'missing') return '설치 안 됨'
  return version ?? '알 수 없음'
}
