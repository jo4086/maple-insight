import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'

import { temporaryJobClassKeyPattern } from '../../../../shared/job-catalog'
import type { JobDataSnapshot, JobDraft, JobGroup } from '../../../../shared/job-data'
import type { JobEditorDraft } from '../../../../shared/job-editor-drafts'
import { pendingWeaponOption } from '../../../../shared/job-weapons'
import { getErrorMessage } from '../../shared/lib/error-message'

import { ClassGroupPicker } from './ClassGroupPicker'
import { DraftRecoveryReview } from './editor/DraftRecoveryReview'
import { JobEditorCloseDialog } from './editor/JobEditorCloseDialog'
import { JobLoadDialog } from './editor/JobLoadDialog'
import { WeaponPicker } from './editor/WeaponPicker'
import { scheduleJobEditorTempSave } from './job-editor-temp-save'
import {
  canEditJobClassKey,
  decodeJobId,
  draftForGroup,
  editableJobGroup,
  isStaleJobDraftError,
  jobDraftChanged,
  jobDraftForSave,
  jobEditPath,
  rebaseJobDraft,
  validateJobDraft,
  withPersistedRevision
} from './job-model'
import { JobStatPicker } from './JobStatPicker'
import { JobTaxonomySelect } from './list/JobTaxonomySelect'
import { loadJobDataAfterCatalogWrites, useJobCatalog } from './list/use-job-catalog'
import { useNavigationWarning } from './use-navigation-warning'

function LabeledField({
  label,
  children,
  className = 'grid gap-2'
}: {
  label: string
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <label className={className}>
      <span className="field-label">{label}</span>
      {children}
    </label>
  )
}

const discardWarning = '저장하지 않은 변경이 있습니다. 변경을 버리고 나갈까요?'

export function JobEditView({ version }: { version: string }): React.JSX.Element {
  const { jobId: encodedJobId } = useParams()
  const jobId = decodeJobId(encodedJobId)
  return <JobEditor key={`${version}:${jobId}`} version={version} jobId={jobId} />
}

function JobEditor({ version, jobId }: { version: string; jobId: string }): React.JSX.Element {
  const navigate = useNavigate()
  const [snapshot, setSnapshot] = useState<JobDataSnapshot | null>(null)
  const [loadOpen, setLoadOpen] = useState(false)
  const taxonomy = useJobCatalog(version, undefined, snapshot?.taxonomy)
  const [draft, setDraft] = useState<JobDraft | null>(null)
  const [baseline, setBaseline] = useState<JobDraft | null>(null)
  const [recovery, setRecovery] = useState<JobEditorDraft | null>(null)
  const [tempSavedDraft, setTempSavedDraft] = useState<JobDraft | null>(null)
  const [tempError, setTempError] = useState('')
  const [cleanupNeeded, setCleanupNeeded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [staleConflict, setStaleConflict] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const hasTemp = useRef(false)
  const cancelTempSave = useRef<(() => void) | null>(null)
  const group = editableJobGroup(snapshot, jobId)
  const classKey = group?.classKey
  const dirty = Boolean(
    draft && baseline && jobDraftChanged(baseline, withPersistedRevision(draft, baseline.revision))
  )
  const recoveryChanged = Boolean(
    recovery &&
    baseline &&
    (recovery.version !== version ||
      recovery.baseline.revision !== (group?.databaseRevision ?? 0) ||
      recovery.baseline.jobName !== baseline.jobName ||
      Boolean(recovery.baseline.pendingDbEdit) !== Boolean(baseline.pendingDbEdit) ||
      jobDraftChanged(recovery.baseline, baseline))
  )

  useEffect(() => {
    if (!version) return
    let active = true
    void loadJobDataAfterCatalogWrites(version)
      .then(async (next) => {
        if (!active) return
        setSnapshot(next)
        if (!jobId) return

        const job = next.jobs.find((candidate) => candidate.jobId === jobId)
        const representativeGroup = editableJobGroup(next, jobId)
        if (!job || !representativeGroup)
          throw new Error('현재 버전에서 편집할 대표 직업을 찾을 수 없습니다.')

        const loaded =
          next.drafts.find((candidate) => candidate.jobId === jobId) ??
          draftForGroup(job, representativeGroup)
        const stored = await window.api.readJobEditorDraft(representativeGroup.classKey)
        if (!active) return
        hasTemp.current = Boolean(stored)
        setRecovery(stored)
        setBaseline(loaded)
        setDraft(loaded)
      })
      .catch((caught: unknown) => {
        if (active) setError(getErrorMessage(caught))
      })
    return () => {
      active = false
    }
  }, [jobId, version])

  const clearTemp = useCallback(async (key: string): Promise<void> => {
    await window.api.clearJobEditorDraft(key)
    hasTemp.current = false
    setTempSavedDraft(null)
    setTempError('')
    setCleanupNeeded(false)
  }, [])

  const runOperation = useCallback(async (operation: () => Promise<void>): Promise<boolean> => {
    if (busy.current) return false
    busy.current = true
    cancelTempSave.current?.()
    setSaving(true)
    setError('')
    try {
      await operation()
      return true
    } catch (caught) {
      setError(getErrorMessage(caught))
      return false
    } finally {
      busy.current = false
      setSaving(false)
    }
  }, [])

  useLayoutEffect(() => {
    if (!draft || !baseline || !classKey || saving || recovery) return
    if (!dirty) {
      // Returning all fields to their original values also removes any prior autosave.
      if (!hasTemp.current || cleanupNeeded) return
      void runOperation(async () => {
        try {
          await clearTemp(classKey)
        } catch (caught) {
          setCleanupNeeded(true)
          throw caught
        }
      })
      return
    }
    if (tempSavedDraft === draft) return
    cancelTempSave.current = scheduleJobEditorTempSave(
      window.api,
      { jobId, classKey, version, draft, baseline },
      () => {
        hasTemp.current = true
      },
      () => {
        setTempSavedDraft(draft)
        setTempError('')
      },
      (caught) => setTempError(getErrorMessage(caught))
    )
    return () => {
      cancelTempSave.current?.()
      cancelTempSave.current = null
    }
  }, [
    baseline,
    classKey,
    cleanupNeeded,
    clearTemp,
    dirty,
    draft,
    jobId,
    recovery,
    runOperation,
    saving,
    tempSavedDraft,
    version
  ])

  const discardChanges = useCallback(async (): Promise<boolean> => {
    if (!classKey) return false
    return runOperation(async () => {
      await clearTemp(classKey)
      setDraft(baseline)
      setRecovery(null)
      setStaleConflict(false)
    })
  }, [baseline, classKey, clearTemp, runOperation])

  const confirmNavigation = useCallback((): boolean | Promise<boolean> => {
    if (busy.current) return false
    if (!dirty && !cleanupNeeded) return true
    return window.confirm(discardWarning) && discardChanges()
  }, [cleanupNeeded, dirty, discardChanges])
  const guarded = dirty || saving || cleanupNeeded
  useNavigationWarning(guarded ? discardWarning : '', confirmNavigation)

  useLayoutEffect(() => window.api.onJobEditorCloseRequest(() => setCloseOpen(true)), [])
  useLayoutEffect(() => {
    const setGuard = (enabled: boolean): void => {
      void window.api.setJobEditorCloseGuard(enabled).catch((caught: unknown) => {
        if (enabled) setError(getErrorMessage(caught))
      })
    }
    if (guarded) setGuard(true)
    return () => {
      if (guarded) setGuard(false)
    }
  }, [guarded])

  const commitDraft = async (
    candidate: JobDraft,
    target: JobGroup,
    successMessage: string
  ): Promise<void> => {
    const validationErrors = validateJobDraft(candidate)
    if (validationErrors.length) throw new Error(validationErrors.join(' '))
    let saved: JobDraft
    try {
      saved = await window.api.savePendingJobEdit({
        version,
        classKey: target.classKey,
        draft: jobDraftForSave(candidate)
      })
    } catch (caught) {
      const stale = isStaleJobDraftError(caught)
      setStaleConflict(stale)
      if (stale)
        throw new Error('편집을 시작한 뒤 DB revision이 바뀌었습니다. 현재 입력을 유지했습니다.')
      throw caught
    }
    const key = target.classKey
    const savedKey = target.source === 'catalog' ? (saved.classKey ?? key) : key
    if (savedKey !== key) {
      setSnapshot(
        (current) =>
          current && {
            ...current,
            jobGroups: current.jobGroups.map((item) =>
              item.classKey === key ? { ...item, classKey: savedKey } : item
            )
          }
      )
    }
    setBaseline(saved)
    setDraft(saved)
    setStaleConflict(false)
    try {
      await clearTemp(savedKey)
    } catch (caught) {
      setCleanupNeeded(true)
      throw new Error(
        `작업본을 저장했지만 임시 저장을 지우지 못했습니다. ${getErrorMessage(caught)}`
      )
    }
    setMessage(successMessage)
  }

  const explicitSave = async (): Promise<boolean> => {
    if (!draft || !group) return false
    if (staleConflict) {
      setError('최신 기준으로 재시도한 뒤 창을 닫아 주세요.')
      return false
    }
    if (!dirty && !cleanupNeeded) return true
    return runOperation(async () => {
      if (dirty) await commitDraft(draft, group, '작업본을 저장했습니다.')
      else await clearTemp(group.classKey)
    })
  }

  const refreshLatest = async (retry: boolean): Promise<void> => {
    if (!version || !draft || !baseline) return
    if (!retry && !window.confirm('현재 입력을 버리고 최신 작업본을 불러올까요?')) return
    await runOperation(async () => {
      const next = await window.api.listJobData(version)
      const latestGroup = editableJobGroup(next, jobId)
      const job = next.jobs.find((item) => item.jobId === jobId)
      if (!latestGroup || !job) throw new Error('편집할 대표 직업을 찾을 수 없습니다.')
      const latest = withPersistedRevision(
        next.drafts.find((item) => item.jobId === jobId) ?? draftForGroup(job, latestGroup),
        latestGroup.databaseRevision ?? 0
      )
      if (classKey && (!retry || classKey !== latestGroup.classKey)) await clearTemp(classKey)
      setSnapshot(next)
      setBaseline(latest)
      setStaleConflict(false)
      if (retry) {
        const candidate = rebaseJobDraft(baseline, draft, latest)
        if (!canEditJobClassKey(latestGroup)) candidate.classKey = latest.classKey
        setDraft(candidate)
        await commitDraft(candidate, latestGroup, '최신 기준으로 작업본을 저장했습니다.')
      } else {
        setDraft(latest)
        setMessage('최신 작업본을 불러왔습니다.')
      }
    })
  }

  const update = <K extends keyof JobDraft>(key: K, value: JobDraft[K]): void => {
    if (busy.current || recovery) return
    setMessage('')
    setTempError('')
    if (!staleConflict) setError('')
    setDraft((current) => (current ? { ...current, [key]: value } : current))
  }

  const representativeGroups = useMemo(
    () =>
      snapshot?.jobGroups.filter(({ representativeJobId }) => representativeJobId === jobId) ?? [],
    [jobId, snapshot]
  )
  const snapshotWeapons = snapshot?.weaponTypes ?? []
  const options = taxonomy.catalog
    ? [
        ...snapshotWeapons.filter(({ key }) => !key.startsWith('pending:')),
        ...taxonomy.catalog.pendingWeaponTypes.map(pendingWeaponOption)
      ]
    : snapshotWeapons

  const loadJob = async (nextJobId: string): Promise<void> => {
    if (nextJobId !== jobId) {
      const allowed = confirmNavigation()
      if (!(await allowed)) {
        if (typeof allowed !== 'boolean') setLoadOpen(false)
        return
      }
      navigate(jobEditPath(nextJobId))
    }
    setLoadOpen(false)
  }

  const closeWindow = async (save: boolean): Promise<void> => {
    if (busy.current) return
    setCloseOpen(false)
    const canClose = save ? await explicitSave() : await discardChanges()
    if (!canClose) {
      setLoadOpen(false)
      return
    }
    try {
      await window.api.confirmJobEditorClose()
    } catch (caught) {
      setError(getErrorMessage(caught))
    }
  }

  return (
    <div className="mx-auto max-w-[984px] px-[42px] pt-[42px] pb-24 max-[1200px]:px-7 max-[767px]:px-4 max-[767px]:pt-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-app-border pb-4">
        <div>
          <p className="m-0 text-caption font-bold tracking-eyebrow text-app-accent">
            JOB EDITOR · {version}
          </p>
          <h1 className="my-2 text-page-title font-bold tracking-page-title">직업 에디터</h1>
          <p className="m-0 text-small text-app-muted">
            「저장하기」를 눌러야 DB 반영 대기 목록에 등록됩니다. 입력 중인 내용은 임시 저장되어
            앱이 비정상 종료되면 복구할 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {draft && draft.jobId === jobId && (
            <span
              className={`text-small ${dirty || saving ? 'text-app-warning' : 'text-app-accent'}`}
            >
              {saving
                ? '저장 중...'
                : dirty
                  ? `저장하지 않은 변경 · ${tempError ? '임시 저장 실패' : tempSavedDraft === draft ? '임시 저장됨' : '임시 저장 대기'}`
                  : `저장됨 · revision ${draft.revision}`}
            </span>
          )}
          <button className="action-secondary" type="button" onClick={() => setLoadOpen(true)}>
            불러오기
          </button>
        </div>
      </header>

      {loadOpen && (
        <JobLoadDialog
          snapshot={snapshot}
          loading={!snapshot && Boolean(version) && !error}
          error={snapshot ? '' : error}
          currentJobId={jobId}
          onClose={() => setLoadOpen(false)}
          onConfirm={(nextJobId) => void loadJob(nextJobId)}
        />
      )}

      {closeOpen && (
        <JobEditorCloseDialog
          saving={saving}
          onSave={() => void closeWindow(true)}
          onDiscard={() => void closeWindow(false)}
          onCancel={() => setCloseOpen(false)}
        />
      )}

      {recovery && baseline && (
        <div
          className="mb-4 flex flex-wrap items-center gap-2 rounded-app border border-app-warning-border bg-app-warning-bg p-3 text-small text-app-warning"
          role="status"
        >
          <span>저장하지 않은 변경이 있습니다. 복구할까요?</span>
          {recoveryChanged && <span>그 사이 저장된 내용이 바뀌었습니다.</span>}
          <button
            className="action-primary"
            type="button"
            disabled={saving}
            onClick={() => {
              if (recoveryChanged) {
                const latest = withPersistedRevision(baseline, group?.databaseRevision ?? 0)
                setBaseline(latest)
                const restored = rebaseJobDraft(recovery.baseline, recovery.draft, latest)
                if (!canEditJobClassKey(group)) restored.classKey = latest.classKey
                setDraft(restored)
              } else {
                setTempSavedDraft(recovery.draft)
                setDraft(recovery.draft)
              }
              setRecovery(null)
            }}
          >
            복구
          </button>
          <button
            className="action-secondary"
            type="button"
            disabled={saving}
            onClick={() => void discardChanges()}
          >
            버리기
          </button>
        </div>
      )}
      {tempError && (
        <p className="text-small text-app-danger" role="alert">
          임시 저장 실패 · {tempError}
        </p>
      )}
      {error && (
        <div
          className="mb-4 rounded-app border border-app-danger-border bg-app-danger-bg p-3 text-small text-app-danger"
          role="alert"
        >
          {error}
        </div>
      )}
      {!jobId && (
        <>
          <p className="m-0 text-body text-app-muted">불러오기로 편집할 직업을 고르세요.</p>
          {!!snapshot?.skippedWorkbenchEdits?.length && (
            <p className="my-3 text-small text-app-warning" role="status">
              대기 편집이 있어 기존 작업본을 옮기지 않은 직업:{' '}
              {snapshot.skippedWorkbenchEdits.join(', ')}
            </p>
          )}
          <DraftRecoveryReview version={version} onSnapshot={setSnapshot} />
        </>
      )}
      {jobId && draft?.jobId !== jobId && !error && (
        <p className="m-0 text-body text-app-muted">직업 정보를 불러오는 중입니다.</p>
      )}
      {draft && draft.jobId === jobId && !recovery && (
        <>
          {staleConflict && (
            <div
              className="mb-4 flex flex-wrap items-center gap-2 rounded-app border border-app-warning-border bg-app-warning-bg p-3 text-small text-app-warning"
              role="status"
            >
              <span>현재 입력을 유지했습니다.</span>
              <button
                className="action-secondary"
                disabled={saving}
                type="button"
                onClick={() => void refreshLatest(false)}
              >
                최신 작업본 불러오기
              </button>
              <button
                className="action-primary"
                disabled={saving}
                type="button"
                onClick={() => void refreshLatest(true)}
              >
                최신 기준으로 재시도
              </button>
            </div>
          )}
          {message && (
            <div
              className="mb-4 rounded-app border border-app-accent-border bg-app-accent-bg p-3 text-small text-app-accent"
              role="status"
            >
              {message}
            </div>
          )}

          <section className="grid gap-3">
            <LabeledField
              label="jobID"
              className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]"
            >
              <input
                className="h-8 w-full max-w-[320px] rounded-app border border-app-border bg-app-input px-3 font-mono text-body"
                readOnly
                value={draft.jobId}
              />
            </LabeledField>
            <fieldset className="grid gap-2">
              <legend className="field-label mb-2">직업명</legend>
              {(['displayName', 'englishName'] as const).map((field) => (
                <LabeledField
                  key={field}
                  label={field === 'displayName' ? '한글' : '영어'}
                  className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]"
                >
                  <input
                    className="h-8 w-full max-w-[320px] rounded-app border border-app-border bg-app-input px-3 text-body"
                    value={draft[field] ?? ''}
                    onChange={(event) => update(field, event.target.value)}
                  />
                </LabeledField>
              ))}
              <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]">
                <span className="field-label">원본</span>
                <span className="text-body text-app-muted">{draft.jobName}</span>
              </div>
              <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]">
                <span className="field-label" id="job-editor-key-label">
                  Key
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {!canEditJobClassKey(group) ? (
                    <span className="font-mono text-body text-app-muted">{draft.classKey}</span>
                  ) : (
                    <input
                      aria-labelledby="job-editor-key-label"
                      className="h-8 w-full max-w-[320px] rounded-app border border-app-border bg-app-input px-3 font-mono text-body"
                      value={draft.classKey ?? ''}
                      onChange={(event) => update('classKey', event.target.value)}
                    />
                  )}
                  {temporaryJobClassKeyPattern.test(draft.classKey ?? '') && (
                    <span className="text-small text-app-muted">앱에서 추가</span>
                  )}
                </div>
              </div>
            </fieldset>
            <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]">
              <span className="field-label">직업군</span>
              <ClassGroupPicker
                value={draft.classGroup}
                onChange={(value) => update('classGroup', value)}
              />
            </div>
            {(['affiliation', 'race'] as const).map((field) => (
              <LabeledField
                key={field}
                label={field === 'race' ? '종족' : '소속'}
                className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]"
              >
                <JobTaxonomySelect
                  field={field}
                  taxonomy={taxonomy}
                  value={draft[field] ?? ''}
                  className="w-full max-w-[320px]"
                  placeholder="선택 안 함"
                  onChange={(value) => update(field, value)}
                />
              </LabeledField>
            ))}
            <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]">
              <span className="field-label">주스탯</span>
              <JobStatPicker
                label="주스탯"
                value={draft.mainStat}
                onChange={(value) => update('mainStat', value)}
              />
            </div>
            <div className="grid grid-cols-[112px_minmax(0,1fr)] items-center gap-3 max-[480px]:grid-cols-[88px_minmax(0,1fr)]">
              <span className="field-label">부스탯</span>
              <JobStatPicker
                label="부스탯"
                value={draft.subStat}
                onChange={(value) => update('subStat', value)}
              />
            </div>
          </section>

          <section className="mt-6 border-t border-app-border pt-5">
            <h2 className="section-title">전직 ID 연결</h2>
            <p className="mb-4 border-l-2 border-app-warning-border py-1 pl-3 text-small text-app-warning">
              전직 연결은 DB 전직 트리를 그대로 보여 주며 여기서 바꿀 수 없습니다.
            </p>
            {representativeGroups.length > 0 ? (
              <div className="divide-y divide-app-border">
                {representativeGroups
                  .flatMap((group) => group.advancements)
                  .map((advancement) => (
                    <div
                      className="grid grid-cols-[70px_100px_minmax(0,1fr)] gap-3 px-1 py-3 text-small"
                      key={`${advancement.stage}-${advancement.jobId}`}
                    >
                      <span>{advancement.stage}차</span>
                      <code>{advancement.jobId}</code>
                      <span>{advancement.jobName}</span>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="m-0 text-small text-app-muted">연결된 DB 전직 정보가 없습니다.</p>
            )}
          </section>

          <div className="mt-6 grid gap-4">
            <p className="border-l-2 border-app-warning-border py-1 pl-3 text-small text-app-warning">
              직업군에 맞는 무기가 목록에 표시됩니다.
            </p>
            <WeaponPicker
              label="주무기"
              category="weapon"
              selected={draft.primaryWeapons}
              options={options}
              onAddPending={taxonomy.catalog ? taxonomy.addPendingWeapon : undefined}
              classGroup={draft.classGroup}
              classKey={representativeGroups[0]?.classKey}
              disabled={saving || staleConflict}
              onChange={(keys) => update('primaryWeapons', keys)}
            />
            <WeaponPicker
              label="보조무기"
              category="subWeapon"
              selected={draft.secondaryWeapons}
              options={options}
              onAddPending={taxonomy.catalog ? taxonomy.addPendingWeapon : undefined}
              classGroup={draft.classGroup}
              classKey={representativeGroups[0]?.classKey}
              disabled={saving || staleConflict}
              onChange={(keys) => update('secondaryWeapons', keys)}
            />
          </div>

          <section className="mt-6 border-t border-app-border pt-5" aria-label="스킬 정보">
            <h2 className="section-title">스킬 정보</h2>
            <div className="h-28" />
          </section>

          <footer className="fixed right-0 bottom-0 left-[244px] z-20 flex items-center justify-end gap-2 border-t border-app-border bg-app-header px-7 py-3 backdrop-blur-xl max-[767px]:left-0">
            <button
              className="action-secondary"
              disabled={saving}
              type="button"
              onClick={async () => {
                if (await confirmNavigation()) navigate('/class')
              }}
            >
              목록으로
            </button>
            <button
              className="action-primary"
              disabled={(!dirty && !cleanupNeeded) || saving || staleConflict}
              type="button"
              onClick={() => void explicitSave()}
            >
              {saving ? '저장 중...' : '저장하기'}
            </button>
          </footer>
        </>
      )}
    </div>
  )
}
