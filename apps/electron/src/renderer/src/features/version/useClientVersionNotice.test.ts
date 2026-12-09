import { describe, expect, it, vi } from 'vitest'

import { clientVersionNotice } from './useClientVersionNotice'

const live = {
  status: 'detected',
  server: 'live',
  version: '1.2.421',
  loggedAt: '2026-11-24T12:32:18.380Z'
} as const

describe('clientVersionNotice', () => {
  it('asks to register an installed client version that is not in the list', () => {
    const notice = clientVersionNotice(live, ['1.2.419'], '1.2.419', vi.fn())
    expect(notice).toMatchObject({
      kind: 'warning',
      title: '설치된 클라이언트 1.2.421이 등록되지 않았습니다',
      action: { label: '업로드 화면 열기', view: 'upload' }
    })
  })

  it('offers to switch when the current version differs from the installed client', () => {
    const change = vi.fn()
    const notice = clientVersionNotice(live, ['1.2.421', '1.2.419'], '1.2.419', change)
    expect(notice?.title).toBe('현재 버전 1.2.419 · 설치된 클라이언트 1.2.421')
    const action = notice?.action
    if (!action || !('run' in action)) throw new Error('expected a run action')
    action.run()
    expect(change).toHaveBeenCalledWith('1.2.421')
  })

  it('stays quiet when the current version matches', () => {
    expect(clientVersionNotice(live, ['1.2.421'], '1.2.421', vi.fn())).toBeNull()
  })

  it('labels test-server clients and reports unknown versions', () => {
    const test = { ...live, server: 'test', version: '1.2.192' } as const
    expect(clientVersionNotice(test, [], '', vi.fn())?.title).toBe(
      '설치된 클라이언트 테스트 서버 1.2.192이 등록되지 않았습니다'
    )
    expect(
      clientVersionNotice({ status: 'unknown', reason: 'Patcher.log가 없습니다.' }, [], '', vi.fn())
    ).toMatchObject({ kind: 'info', message: 'Patcher.log가 없습니다.' })
  })
})
