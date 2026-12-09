import { useEffect, useRef, useState } from 'react'

import type { InstalledClientVersion } from '../../../../shared/skill-images'
import { getErrorMessage } from '../../shared/lib/error-message'
import type {
  ClientSkillTableExportProgress,
  DataDirectoryConversionProgress,
  DataDirectoryConversionResult,
  DataDirectoryInfo
} from '../../shared/types/data-file'

import { formatLocalDate } from './release-date'

export function useDataImport(
  currentVersion: string,
  refreshVersions: (preferredCurrentVersion?: string) => Promise<void>,
  setError: (message: string) => void
) {
  const [directory, setDirectory] = useState<DataDirectoryInfo | null>(null)
  const [releasedOn, setReleasedOn] = useState('')
  const [activeConversionId, setActiveConversionId] = useState<string | null>(null)
  const activeConversionIdRef = useRef<string | null>(null)
  const [conversionProgress, setConversionProgress] =
    useState<DataDirectoryConversionProgress | null>(null)
  const [conversionResult, setConversionResult] = useState<DataDirectoryConversionResult | null>(
    null
  )
  const [clientVersion, setClientVersion] = useState<InstalledClientVersion | null>(null)
  const [isExportingClient, setIsExportingClient] = useState(false)
  const [clientExportProgress, setClientExportProgress] =
    useState<ClientSkillTableExportProgress | null>(null)
  const targetVersion =
    directory && /^\d+\.\d+\.\d+$/.test(directory.name) ? directory.name : currentVersion

  useEffect(
    () =>
      window.api.onDataDirectoryConversionProgress((progress) => {
        if (progress.sessionId === activeConversionIdRef.current) {
          setConversionProgress(progress)
        }
      }),
    []
  )

  useEffect(() => {
    let active = true
    void window.api.getInstalledClientVersion().then(
      (result) => {
        if (active) setClientVersion(result)
      },
      (caught: unknown) => {
        if (active) setClientVersion({ status: 'unknown', reason: getErrorMessage(caught) })
      }
    )
    return () => {
      active = false
    }
  }, [])

  const selectDirectory = (selected: DataDirectoryInfo): void => {
    setDirectory(selected)
    setConversionProgress(null)
    setConversionResult(null)
    setReleasedOn(formatLocalDate(new Date()))
  }

  /** 설치된 클라이언트에서 CSV 6개를 추출해 그 폴더를 선택한 상태로 만든다. 변환은 사용자가 이어서 누른다. */
  const exportFromClient = async (): Promise<void> => {
    if (isExportingClient || activeConversionIdRef.current) return
    setError('')
    setIsExportingClient(true)
    setClientExportProgress(null)
    const unsubscribe = window.api.onClientSkillTableExportProgress(setClientExportProgress)
    try {
      selectDirectory(await window.api.exportClientSkillTables())
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      unsubscribe()
      setIsExportingClient(false)
      setClientExportProgress(null)
    }
  }

  const open = async (): Promise<void> => {
    try {
      setError('')
      const selected = await window.api.openDataDirectory()
      if (selected) selectDirectory(selected)
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  const convert = async (): Promise<void> => {
    if (!directory || !targetVersion || activeConversionIdRef.current) return

    const sessionId = crypto.randomUUID()
    activeConversionIdRef.current = sessionId
    setActiveConversionId(sessionId)
    setConversionProgress(null)
    setConversionResult(null)
    setError('')

    try {
      const result = await window.api.convertDataDirectory({
        sessionId,
        directoryPath: directory.path,
        targetVersion,
        releasedOn: releasedOn || null
      })

      if (activeConversionIdRef.current === sessionId) {
        setConversionResult(result)

        if (result.status === 'success') {
          await refreshVersions(result.summary.targetVersion)
        }
      }
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      if (activeConversionIdRef.current === sessionId) {
        activeConversionIdRef.current = null
        setActiveConversionId(null)
      }
    }
  }

  const cancel = async (): Promise<void> => {
    if (!activeConversionId) return
    await window.api.cancelDataFileConversion(activeConversionId)
  }

  return {
    directory,
    releasedOn,
    setReleasedOn,
    activeConversionId,
    conversionProgress,
    conversionResult,
    targetVersion,
    clientVersion,
    isExportingClient,
    clientExportProgress,
    exportFromClient,
    open,
    convert,
    cancel
  }
}
