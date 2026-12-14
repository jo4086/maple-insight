import { useEffect, useRef } from 'react'
import type { NavigateFunction } from 'react-router'

import { getErrorMessage } from '../../shared/lib/error-message'
import type { PushNotification } from '../notifications/useNotifications'
import type { VersionContextValue } from '../version/model'

import { jobEditPath } from './job-model'

export function useJobEditorDraftNotice(
  version: VersionContextValue,
  push: (notification: PushNotification) => void,
  runWithNavigationGuard: (action: () => void) => Promise<void>,
  navigate: NavigateFunction,
  setError: (message: string) => void
): void {
  const notified = useRef(false)
  const { versionStatus, versions, changeCurrentVersion } = version
  useEffect(() => {
    if (notified.current || versionStatus === 'loading') return
    let active = true
    void window.api
      .listJobEditorDrafts()
      .then((drafts) => {
        if (!active) return
        notified.current = true
        const first = drafts.find((draft) => versions.includes(draft.version)) ?? drafts[0]
        if (!first) return
        push({
          kind: 'warning',
          title: `저장하지 않은 직업 편집 ${drafts.length}건`,
          message: `${first.jobId} · ${first.version}`,
          action: {
            label: '에디터 열기',
            run: () => {
              void runWithNavigationGuard(() => {
                changeCurrentVersion(first.version)
                navigate(jobEditPath(first.jobId))
              })
            }
          }
        })
      })
      .catch((error: unknown) => {
        if (!active) return
        notified.current = true
        setError(getErrorMessage(error))
      })
    return () => {
      active = false
    }
  }, [
    changeCurrentVersion,
    navigate,
    push,
    runWithNavigationGuard,
    setError,
    versionStatus,
    versions
  ])
}
