import { useEffect, useState } from 'react'

import type { GroupAction, GroupData } from '../../../../shared/skill-groups'
import { getErrorMessage } from '../../shared/lib/error-message'
import { UndoToast } from '../jobs/list/UndoToast'

import { inverse } from './group-model'

export function useSkillGroups(
  version: string,
  includeCandidates = false,
  excludeLowStages = false,
  includeMembers = false
) {
  const [data, setData] = useState<GroupData>()
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [undo, setUndo] = useState<GroupAction>()
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let active = true
    if (!version) return
    setBusy(true)
    setReadError('')
    void window.api
      .listSkillGroups(version, {
        excludeLowStages,
        candidates: includeCandidates,
        members: includeMembers
      })
      .then(
        (value) => {
          if (active) setData(value)
        },
        (e) => {
          if (active) {
            setData(undefined)
            setReadError(getErrorMessage(e))
          }
        }
      )
      .finally(() => {
        if (active) setBusy(false)
      })
    return () => {
      active = false
    }
  }, [version, refresh, includeCandidates, excludeLowStages, includeMembers])
  useEffect(() => {
    if (!undo) return
    const timeout = setTimeout(() => setUndo(undefined), 6000)
    return () => clearTimeout(timeout)
  }, [undo])
  async function run(action: GroupAction, reversing = false) {
    if (busy || !data) return
    setBusy(true)
    setError('')
    try {
      const result = await window.api.applySkillGroupChanges(version, action)
      if (result.warning) setError(result.warning)
      if (result.changed) setUndo(reversing ? undefined : inverse(data, action, result))
      setRefresh((n) => n + 1)
    } catch (e) {
      setError(getErrorMessage(e))
      setBusy(false)
    }
  }
  const status = (
    <>
      {(readError || error) && (
        <div role="alert" className="flex items-center gap-3 py-2 text-small text-app-danger">
          {readError || error}
          <button
            className="action-secondary"
            disabled={busy}
            onClick={() => {
              setError('')
              setRefresh((n) => n + 1)
            }}
          >
            새로고침
          </button>
        </div>
      )}
      {/* 자리를 차지하지 않게 가장 가까운 relative 영역 가운데에 띄운다(탭 전환 때 높이가 흔들리지 않게). */}
      {busy && (
        <div
          role="status"
          aria-label="스킬 묶음 처리 중"
          className="pointer-events-none absolute inset-0 z-30 grid place-items-center"
        >
          <span className="size-8 animate-spin rounded-full border-4 border-app-border border-t-app-accent" />
        </div>
      )}
      {undo && !busy && data && (
        <UndoToast
          message="변경을 반영했습니다"
          onUndo={() => void run(undo, true)}
          onClose={() => setUndo(undefined)}
        />
      )}
    </>
  )
  return { data, busy, status, run }
}
