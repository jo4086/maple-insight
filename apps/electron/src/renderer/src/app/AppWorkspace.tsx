import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useJobEditorDraftNotice } from '../features/jobs/use-job-editor-draft-notice'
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
  const dataImport = useDataImport(version.currentVersion, version.refreshVersions, setError)
  const validation = useValidation(version.currentVersion, setError)
  const versionActions = createVersionActions(version.refreshVersions)
  const notifications = useNotifications()
  const screenshot = useScreenshot(notifications.push, notifications.close)
  const appearance = useTheme()
  const wcr2 = useWcr2(notifications.push)
  useClientVersionNotice(version, dataImport.clientVersion, notifications.push)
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
