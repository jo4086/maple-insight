import { useEffect, useRef, useState } from 'react'

import {
  compareJobIds,
  isCatalogJobId,
  type JobCatalog,
  type PromoteJobsRequest
} from '../../../../../shared/job-catalog'
import type { JobDataSnapshot } from '../../../../../shared/job-data'
import { getErrorMessage } from '../../../shared/lib/error-message'

// A newly mounted job screen waits for writes started by the previous screen.
let pendingCatalogWrite = Promise.resolve()

export function loadJobDataAfterCatalogWrites(version: string): Promise<JobDataSnapshot> {
  return pendingCatalogWrite.then(() => window.api.listJobData(version))
}

type UndoAction = { message: string; run: () => void }

export function useJobCatalog(version: string, onGroupsChanged: () => void) {
  const [catalog, setCatalog] = useState<JobCatalog | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [undo, setUndo] = useState<UndoAction | null>(null)
  const busy = useRef(false)

  useEffect(() => {
    let active = true
    void pendingCatalogWrite
      .then(() => window.api.getJobCatalog())
      .then(
        (next) => {
          if (active) setCatalog(next)
        },
        (caught: unknown) => {
          if (active) setError(getErrorMessage(caught))
        }
      )
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!undo) return
    const timer = window.setTimeout(() => setUndo(null), 5000)
    return () => window.clearTimeout(timer)
  }, [undo])

  const setHidden = async (
    ids: string[],
    hidden: boolean,
    offerUndo = false,
    baseline = catalog
  ): Promise<void> => {
    if (!baseline || busy.current) return
    const current = new Set(baseline.hiddenJobIds)
    const jobIds = [...new Set(ids)].filter(
      (id) => isCatalogJobId(id) && current.has(id) !== hidden
    )
    if (!jobIds.length) return

    busy.current = true
    setSaving(true)
    setError('')
    setUndo(null)
    for (const id of jobIds) {
      if (hidden) current.add(id)
      else current.delete(id)
    }
    setCatalog({ ...baseline, hiddenJobIds: [...current].sort(compareJobIds) })

    const persist = async (): Promise<void> => {
      let persisted = baseline
      const updatedIds: string[] = []
      try {
        for (let offset = 0; offset < jobIds.length; offset += 500) {
          const batch = jobIds.slice(offset, offset + 500)
          persisted = await window.api.setJobsHidden({ jobIds: batch, hidden })
          updatedIds.push(...batch)
        }
      } catch (caught) {
        setError(getErrorMessage(caught))
      } finally {
        setCatalog(persisted)
        if (offerUndo && updatedIds.length)
          setUndo({
            message: '숨김 처리됨',
            run: () => void setHidden(updatedIds, false, false, persisted)
          })
        busy.current = false
        setSaving(false)
      }
    }
    pendingCatalogWrite = persist()
    await pendingCatalogWrite
  }

  const changeGroups = async (
    persist: () => Promise<JobCatalog>,
    makeUndo?: (next: JobCatalog) => UndoAction
  ): Promise<boolean> => {
    if (!catalog || busy.current) return false
    busy.current = true
    setSaving(true)
    setError('')
    setUndo(null)

    const update = persist()
    pendingCatalogWrite = update.then(
      () => {},
      () => {}
    )
    try {
      const next = await update
      setCatalog(next)
      if (makeUndo) setUndo(makeUndo(next))
      onGroupsChanged()
      return true
    } catch (caught) {
      const message = getErrorMessage(caught)
      setError(
        message.includes('already-classified')
          ? '이미 정식 직업에 연결된 jobID가 있습니다.'
          : message
      )
      return false
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const promote = (request: PromoteJobsRequest): Promise<boolean> =>
    changeGroups(
      () => window.api.promoteJobs(version, request),
      (next) => {
        const promoted = next.promotedClasses.find((item) =>
          item.stages.some(({ jobId }) => jobId === request.stages[0].jobId)
        )
        return {
          message: '정식 직업으로 올림',
          run: () => {
            if (promoted) void changeGroups(() => window.api.demoteClass(promoted.classKey))
          }
        }
      }
    )

  const demote = (classKey: string): void => {
    const item = catalog?.promotedClasses.find((entry) => entry.classKey === classKey)
    if (!item) return
    const { displayName, affiliation, classGroup, stages } = item
    void changeGroups(
      () => window.api.demoteClass(classKey),
      () => ({
        message: '미분류로 내림',
        run: () =>
          void changeGroups(() =>
            window.api.promoteJobs(version, { displayName, affiliation, classGroup, stages })
          )
      })
    )
  }

  return {
    catalog,
    error,
    saving,
    canSetHidden: Boolean(catalog) && !saving,
    setHidden,
    promote,
    demote,
    undo
  }
}
