import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useJobEditorDraftNotice } from '../features/jobs/use-job-editor-draft-notice'
import { useClientReleaseNotice } from '../features/news/useClientReleaseNotice'
import { useApiDocsNotice } from '../features/nexon/useApiDocsNotice'
import { useNotifications } from '../features/notifications/useNotifications'
import { useValidation } from '../features/operations/useValidation'
import { useScreenshot } from '../features/screenshot/useScreenshot'
import { useDataImport } from '../features/upload/useDataImport'
import { useVersionSelection } from '../features/version/model'
import { useClientVersionNotice } from '../features/version/useClientVersionNotice'
import { createVersionActions } from '../features/version/version-actions'
import { useWcr2 } from '../features/wcr2/useWcr2'
import { AppRoutes } from '../routes/AppRoutes'

import { useTheme } from './useTheme'
import { WorkspaceContext, type NavigationGuard } from './WorkspaceContext'

export function AppWorkspace(): React.JSX.Element {
  const [error, setError] = useState('')
  const navigationGuard = useRef<NavigationGuard | null>(null)
  const setNavigationGuard = useCallback((guard: NavigationGuard | null) => {
    navigationGuard.current = guard
  }, [])
  const runWithNavigationGuard = useCallback(async (action: () => void): Promise<void> => {
    const allowed = navigationGuard.current?.() ?? true
    if (typeof allowed === 'boolean' ? allowed : await allowed) action()
  }, [])
  const navigate = useNavigate()
  const version = useVersionSelection(setError)
  const notifications = useNotifications()
  const dataImport = useDataImport(
    version.currentVersion,
    version.refreshVersions,
    setError,
    (target, { changes, comparisonFailed }) => {
      let message = '직전 등록 버전 없음'
      if (comparisonFailed) message = '직업 변화를 비교하지 못했습니다.'
      else if (changes) {
        const { added, renamed, removed } = changes
        message =
          added.length + renamed.length + removed.length
            ? `직업 변화: 새 ${added.length}, 이름 변경 ${renamed.length}, 없어짐 ${removed.length}`
            : '직업 변화 없음'
      }
      notifications.push({
        kind: comparisonFailed ? 'warning' : 'success',
        title: `${target} DB 등록 완료`,
        message,
        action: {
          label: '직업 정보 열기',
          run: () =>
            void runWithNavigationGuard(() => {
              version.changeCurrentVersion(target)
              navigate('/class')
            })
        }
      })
    }
  )
  const validation = useValidation(version.currentVersion, setError)
  const versionActions = createVersionActions(version.refreshVersions)
  const screenshot = useScreenshot(notifications.push, notifications.close)
  const appearance = useTheme()
  const wcr2 = useWcr2(notifications.push)
  useClientVersionNotice(version, dataImport.clientVersion, notifications.push)
  useClientReleaseNotice(notifications.push)
  useApiDocsNotice(notifications.push)
  useJobEditorDraftNotice(version, notifications.push, runWithNavigationGuard, navigate, setError)

  return (
    <WorkspaceContext.Provider
      value={{
        version,
        dataImport,
        validation,
        versionActions,
        notifications,
        screenshot,
        appearance,
        wcr2,
        runWithNavigationGuard,
        setNavigationGuard,
        error,
        setError
      }}
    >
      <AppRoutes />
    </WorkspaceContext.Provider>
  )
}
