import { useLayoutEffect } from 'react'

import { useWorkspace, type NavigationGuard } from '../../app/WorkspaceContext'

export function useNavigationWarning(message: string, guard?: NavigationGuard): void {
  const { setNavigationGuard } = useWorkspace()

  useLayoutEffect(() => {
    if (!message) return
    setNavigationGuard(guard ?? (() => window.confirm(message)))

    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault()
      event.returnValue = message
    }
    // The job editor coordinates native closing through main. Other editors
    // still rely on beforeunload to protect unsaved inline changes.
    if (!guard) window.addEventListener('beforeunload', warn)
    return () => {
      if (!guard) window.removeEventListener('beforeunload', warn)
      setNavigationGuard(null)
    }
  }, [guard, message, setNavigationGuard])
}
