import { useEffect } from 'react'

import type { ApiDocChange } from '../../../../shared/api-docs'
import type { PushNotification } from '../notifications/useNotifications'

const INTERVAL = 6 * 3600_000

/** 바뀐 카테고리 → 알림 종 내용(줄은 앞의 몇 개만) */
export function apiDocsNotice(changes: ApiDocChange[]): PushNotification {
  const lines = changes.flatMap((c) => [`[${c.kind}] ${c.category}`, ...c.lines.slice(0, 3)])
  return {
    kind: 'info',
    title: `넥슨 Open API 문서 변경 ${changes.length}건`,
    message: lines.slice(0, 8).join('\n') + (lines.length > 8 ? '\n…' : ''),
    action: { label: 'API 문서 보기', view: 'nexon-docs' }
  }
}

/**
 * 앱을 켤 때와 켜져 있는 동안 6시간마다 넥슨 Open API 문서(카테고리별 OpenAPI YAML)가 바뀌었는지 확인한다(사용자 요청 2027-01-01).
 * 처음 실행은 기준만 저장한다. 실패는 세션에 한 번만 알린다.
 */
export function useApiDocsNotice(push: (notification: PushNotification) => void): void {
  useEffect(() => {
    let active = true
    let warned = false
    let timer: ReturnType<typeof setTimeout>
    const run = async (): Promise<void> => {
      const result = await window.api
        .checkApiDocs()
        .catch(() => ({ status: 'error' as const, message: 'API 문서를 확인하지 못했습니다.' }))
      if (!active) return
      if (result.status === 'ok') {
        if (result.changes.length) push(apiDocsNotice(result.changes))
      } else if (!warned) {
        warned = true
        push({ kind: 'warning', title: 'API 문서 변경 확인 실패', message: result.message })
      }
      timer = setTimeout(() => void run(), INTERVAL)
    }
    void run()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [push])
}
