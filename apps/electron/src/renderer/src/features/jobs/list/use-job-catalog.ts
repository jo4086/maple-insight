import { useEffect, useRef, useState } from 'react'

import { compareJobIds, isCatalogJobId, type JobCatalog } from '../../../../../shared/job-catalog'
import { getErrorMessage } from '../../../shared/lib/error-message'

// A newly mounted job screen waits for writes started by the previous screen.
let pendingCatalogWrite = Promise.resolve()

export function useJobCatalog() {
  const [catalog, setCatalog] = useState<JobCatalog | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [undoIds, setUndoIds] = useState<string[]>([])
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
    if (!undoIds.length) return
    const timer = window.setTimeout(() => setUndoIds([]), 5000)
    return () => window.clearTimeout(timer)
  }, [undoIds])

  const setHidden = async (ids: string[], hidden: boolean, offerUndo = false): Promise<void> => {
    if (!catalog || busy.current) return
    const current = new Set(catalog.hiddenJobIds)
    const jobIds = [...new Set(ids)].filter(
      (id) => isCatalogJobId(id) && current.has(id) !== hidden
    )
    if (!jobIds.length) return

    busy.current = true
    setSaving(true)
    setError('')
    setUndoIds([])
    for (const id of jobIds) {
      if (hidden) current.add(id)
      else current.delete(id)
    }
    setCatalog({ ...catalog, hiddenJobIds: [...current].sort(compareJobIds) })

    const persist = async (): Promise<void> => {
      let persisted = catalog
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
        if (offerUndo && updatedIds.length) setUndoIds(updatedIds)
        busy.current = false
        setSaving(false)
      }
    }
    pendingCatalogWrite = persist()
    await pendingCatalogWrite
  }

  return {
    catalog,
    error,
    canSetHidden: Boolean(catalog) && !saving,
    setHidden,
    undoIds,
    undo: () => void setHidden(undoIds, false)
  }
}
