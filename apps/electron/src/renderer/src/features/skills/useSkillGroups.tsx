import { useEffect, useState } from 'react'

import type { GroupAction, GroupData } from '../../../../shared/skill-groups'
import { getErrorMessage } from '../../shared/lib/error-message'
import { UndoToast } from '../jobs/list/UndoToast'

import { inverse } from './group-model'

export function useSkillGroups(
  version: string,
  includeCandidates = false,
  excludeLowStages = false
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
      .listSkillGroups(includeCandidates ? version : undefined, { excludeLowStages })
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
  }, [version, refresh, includeCandidates, excludeLowStages])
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
      {busy && (
        <p role="status" className="text-small text-app-muted">
          스킬 묶음 처리 중…
        </p>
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
