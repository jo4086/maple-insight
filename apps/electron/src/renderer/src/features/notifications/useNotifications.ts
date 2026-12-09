import { useCallback, useState } from 'react'

import type { View } from '../navigation/model'

export type NotificationKind = 'success' | 'error' | 'warning' | 'info'

export type WorkspaceNotification = {
  id: string
  kind: NotificationKind
  title: string
  message: string
  createdAt: string
  read: boolean
  /** 알림에서 바로 이동할 화면 */
  action?: NotificationAction
}

/** 알림의 버튼. 화면으로 이동하거나(view) 바로 동작을 실행한다(run). */
export type NotificationAction = { label: string; view: View } | { label: string; run: () => void }

export type PushNotification = {
  kind: NotificationKind
  title: string
  message: string
  createdAt?: string
  action?: NotificationAction
}

const MAX_NOTIFICATIONS = 50

export function useNotifications() {
  const [items, setItems] = useState<WorkspaceNotification[]>([])
  const [isOpen, setIsOpen] = useState(false)

  const push = useCallback((notification: PushNotification): void => {
    setItems((current) =>
      [
        {
          ...notification,
          id: crypto.randomUUID(),
          createdAt: notification.createdAt ?? new Date().toISOString(),
          read: false
        },
        ...current
      ].slice(0, MAX_NOTIFICATIONS)
    )
  }, [])

  const close = useCallback((): void => setIsOpen(false), [])

  const toggle = useCallback((): void => {
    const nextOpen = !isOpen
    setIsOpen(nextOpen)
    if (nextOpen) setItems((current) => current.map((item) => ({ ...item, read: true })))
  }, [isOpen])

  const dismiss = useCallback((id: string): void => {
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const clear = useCallback((): void => setItems([]), [])

  return {
    items,
    unreadCount: items.filter((item) => !item.read).length,
    isOpen,
    push,
    close,
    toggle,
    dismiss,
    clear
  }
}
