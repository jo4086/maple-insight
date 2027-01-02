import { Outlet, useLocation, useNavigate } from 'react-router'

import { useWorkspace } from '../app/WorkspaceContext'
import { AppShell } from '../components/layout/AppShell'
import { ComparePage } from '../pages/WorkspacePages'
import { viewFromPath, viewPaths } from '../routes/paths'

export function WorkspaceLayout(): React.JSX.Element {
  const {
    version,
    notifications,
    screenshot,
    appearance,
    runWithNavigationGuard,
    error,
    setError
  } = useWorkspace()
  const navigate = useNavigate()
  const view = viewFromPath(useLocation().pathname)
  const navigateWithGuard = (path: string): void => {
    void runWithNavigationGuard(() => navigate(path))
  }

  return (
    <AppShell
      layout={
        view === 'compare' || view === 'version-preview'
          ? 'workspace'
          : view === 'class' ||
              view === 'class-editor' ||
              view.startsWith('skill-') ||
              (view.startsWith('nexon-') && view !== 'nexon-changes') ||
              view.startsWith('patch-')
            ? 'document'
            : 'default'
      }
      view={view}
      currentVersion={version.currentVersion}
      versions={version.versions}
      onNavigate={(nextView) => navigateWithGuard(viewPaths[nextView])}
      onCurrentVersionChange={(nextVersion) => {
        if (nextVersion !== version.currentVersion)
          void runWithNavigationGuard(() => version.changeCurrentVersion(nextVersion))
      }}
      onCaptureScreenshot={screenshot.capture}
      isCapturingScreenshot={screenshot.isCapturing}
      notifications={notifications.items}
      unreadNotificationCount={notifications.unreadCount}
      isNotificationsOpen={notifications.isOpen}
      onToggleNotifications={notifications.toggle}
      onCloseNotifications={notifications.close}
      onDismissNotification={notifications.dismiss}
      onClearNotifications={notifications.clear}
      theme={appearance.theme}
      onToggleTheme={appearance.toggleTheme}
    >
      {error && (
        <div
          className="mb-5 flex justify-between rounded-app border border-app-danger-border bg-app-danger-bg px-3.5 py-3 text-small text-app-danger"
          role="alert"
        >
          {error}
          <button className="border-0 bg-transparent text-inherit" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}
      <Outlet />
      <ComparePage view={view} />
    </AppShell>
  )
}
