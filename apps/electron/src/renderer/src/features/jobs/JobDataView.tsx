import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { isCatalogJobId } from '../../../../shared/job-catalog'
import type { JobDataSnapshot, JobSummary } from '../../../../shared/job-data'
import { getErrorMessage } from '../../shared/lib/error-message'

import { JobDetailPanel } from './detail/JobDetailPanel'
import { JobNotices } from './detail/JobNotices'
import { useInlineJobEdit } from './detail/use-inline-job-edit'
import {
  emptyJobFilters,
  fallbackJobs,
  filterJobGroups,
  filterJobs,
  jobEditPath
} from './job-model'
import { JobDataTabs, type JobDataTab } from './JobDataTabs'
import { BulkActionBar } from './list/BulkActionBar'
import { ClassJobTable } from './list/ClassJobTable'
import {
  buildClassJobRows,
  buildUnclassifiedJobRows,
  visibleUnclassifiedRows
} from './list/job-list-model'
import { JobListToolbar } from './list/JobListToolbar'
import { PromoteJobsDialog } from './list/PromoteJobsDialog'
import { UnclassifiedJobTable } from './list/UnclassifiedJobTable'
import { UndoToast } from './list/UndoToast'
import { loadJobDataAfterCatalogWrites, useJobCatalog } from './list/use-job-catalog'
import { useRowSelection } from './list/use-row-selection'

export function JobDataView({
  version,
  versions
}: {
  version: string
  versions: string[]
}): React.JSX.Element {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'unclassified' ? 'unclassified' : 'formal'
  const changeTab = (nextTab: JobDataTab): void => {
    if (tab === nextTab) return
    const next = new URLSearchParams(searchParams)
    if (nextTab === 'formal') next.delete('tab')
    else next.set('tab', nextTab)
    setSearchParams(next)
  }
  const [snapshot, setSnapshot] = useState<JobDataSnapshot | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [filters, setFilters] = useState(emptyJobFilters)
  const [showHidden, setShowHidden] = useState(true)
  const [error, setError] = useState('')
  const [promoting, setPromoting] = useState<JobSummary[]>([])
  const [catalogRevision, setCatalogRevision] = useState(0)
  const catalog = useJobCatalog(version, () => setCatalogRevision((revision) => revision + 1))

  useEffect(() => {
    setSnapshot(null)
    setSelectedId('')
    setFilters(emptyJobFilters())
    setPromoting([])
  }, [version])

  useEffect(() => {
    let active = true
    setError('')
    if (!version) return

    void loadJobDataAfterCatalogWrites(version).then(
      (next) => {
        if (active) setSnapshot(next)
      },
      (caught: unknown) => {
        if (active) setError(getErrorMessage(caught))
      }
    )
    return () => {
      active = false
    }
  }, [version, catalogRevision])

  const groups = useMemo(() => snapshot?.jobGroups ?? [], [snapshot])
  const fallback = useMemo(
    () => fallbackJobs(snapshot?.jobs ?? [], groups, snapshot?.drafts ?? []),
    [groups, snapshot]
  )
  const classRows = useMemo(() => {
    const drafts = snapshot?.drafts ?? []
    return buildClassJobRows(
      filterJobGroups(groups, drafts, filters),
      drafts,
      snapshot?.weaponTypes
    )
  }, [groups, snapshot, filters])
  const unclassifiedRows = useMemo(
    () =>
      buildUnclassifiedJobRows(
        filterJobs(fallback, snapshot?.drafts ?? [], filters),
        catalog.catalog?.hiddenJobIds ?? []
      ),
    [fallback, snapshot, filters, catalog.catalog]
  )
  const visibleRows = visibleUnclassifiedRows(unclassifiedRows, showHidden)
  const hiddenIds = new Set(catalog.catalog?.hiddenJobIds)
  const hiddenCount = fallback.filter(({ jobId }) => hiddenIds.has(jobId)).length

  const classSelection = useRowSelection(
    version,
    classRows.map(({ jobId }) => jobId)
  )
  const unclassifiedSelection = useRowSelection(
    version,
    visibleRows.map(({ jobId }) => jobId)
  )
  const selectedGroup =
    groups.find(({ representativeJobId }) => representativeJobId === selectedId) ?? null
  const selectedJob = selectedGroup
    ? { jobId: selectedId, jobName: selectedGroup.representativeName }
    : (fallback.find(({ jobId }) => jobId === selectedId) ?? null)
  const edit = useInlineJobEdit(version, selectedId, selectedJob, snapshot, setSnapshot)
  const editableIds = new Set(
    snapshot?.editorAvailable ? snapshot.jobs.map(({ jobId }) => jobId) : []
  )

  const openRow = (jobId: string): void => {
    if (jobId === selectedId || !edit.confirmInlineNavigation()) return
    edit.changeContext(jobId)
    setSelectedId(jobId)
  }

  const openEditor = (jobId: string): void => {
    if (!editableIds.has(jobId) || !edit.confirmInlineNavigation()) return
    edit.changeContext('')
    navigate(jobEditPath(jobId))
  }

  const selectedUnclassifiedIds = unclassifiedSelection.selectedIds.filter(isCatalogJobId)
  const selectedPromotionRows = visibleRows.filter(({ jobId }) =>
    selectedUnclassifiedIds.includes(jobId)
  )
  const setSelectedHidden = (hidden: boolean): void => {
    void catalog.setHidden(selectedUnclassifiedIds, hidden, hidden && !showHidden)
  }

  return (
    <div
      className={`grid min-h-[calc(100vh-65px)] grid-cols-1 ${selectedJob ? 'min-[1101px]:grid-cols-[minmax(0,1fr)_420px]' : ''}`}
    >
      <div className="min-w-0 px-4 pt-4 pb-8 max-[767px]:px-3">
        <JobNotices version={version} versions={versions} />
        {[error, catalog.error].filter(Boolean).map((message, index) => (
          <p
            className="my-3 rounded-md border border-app-danger-border bg-app-danger-bg p-3 text-small text-app-danger"
            key={index}
            role="alert"
          >
            {message}
          </p>
        ))}
        {snapshot && !snapshot.editorAvailable && (
          <p
            className="my-3 rounded-md border border-app-warning-border bg-app-warning-bg p-3 text-small text-app-warning"
            role="status"
          >
            현재 버전의 편집 작업본을 사용할 수 없습니다. DB 직업 데이터는 볼 수 있지만 저장할 수
            없습니다.
          </p>
        )}
        {!version && <p className="text-small text-app-muted">버전을 선택하세요.</p>}
        {version && !snapshot && !error && (
          <p className="text-small text-app-muted">직업 데이터를 불러오는 중입니다.</p>
        )}
        <div className="sticky top-[65px] z-2 border-b max-[767px]:static border-app-border bg-app-bg pt-3">
          <JobListToolbar
            customAffiliations={catalog.catalog?.customAffiliations}
            filters={filters}
            hiddenCount={hiddenCount}
            showHidden={showHidden}
            onFiltersChange={setFilters}
            onShowHiddenChange={setShowHidden}
          />
          <JobDataTabs
            active={tab}
            counts={{ formal: classRows.length, unclassified: visibleRows.length }}
            onChange={changeTab}
          />
          {snapshot &&
            (tab === 'formal' ? (
              <BulkActionBar
                count={classSelection.selectedIds.length}
                onClear={classSelection.clear}
              />
            ) : (
              <BulkActionBar
                count={unclassifiedSelection.selectedIds.length}
                hiddenActions={{
                  disabled: !catalog.canSetHidden || !selectedUnclassifiedIds.length,
                  onHide: () => setSelectedHidden(true),
                  onShow: () => setSelectedHidden(false)
                }}
                promoteAction={{
                  disabled:
                    !catalog.canSetHidden ||
                    selectedPromotionRows.length !== unclassifiedSelection.selectedIds.length,
                  run: () => setPromoting(selectedPromotionRows)
                }}
                onClear={unclassifiedSelection.clear}
              />
            ))}
        </div>
        <section
          aria-labelledby="job-data-tab-formal"
          className="pt-2"
          hidden={tab !== 'formal'}
          id="job-data-panel-formal"
          role="tabpanel"
          tabIndex={0}
        >
          {snapshot && tab === 'formal' && (
            <ClassJobTable
              headingId="job-data-tab-formal"
              canDemote={catalog.canSetHidden}
              onDemote={catalog.demote}
              canEdit={(id) => editableIds.has(id)}
              rows={classRows}
              selectedId={selectedId}
              selection={classSelection}
              onEdit={({ jobId }) => openEditor(jobId)}
              onOpen={openRow}
            />
          )}
        </section>
        <section
          aria-labelledby="job-data-tab-unclassified"
          className="pt-2"
          hidden={tab !== 'unclassified'}
          id="job-data-panel-unclassified"
          role="tabpanel"
          tabIndex={0}
        >
          {snapshot && tab === 'unclassified' && (
            <>
              <UnclassifiedJobTable
                headingId="job-data-tab-unclassified"
                canSetHidden={catalog.canSetHidden}
                canPromote={() => catalog.canSetHidden}
                onPromote={setPromoting}
                rows={visibleRows}
                selectedId={selectedId}
                selection={unclassifiedSelection}
                onOpen={openRow}
                onToggleHidden={({ jobId, hidden }) =>
                  void catalog.setHidden([jobId], !hidden, !hidden && !showHidden)
                }
              />
              {!visibleRows.length && (
                <p className="py-4 text-small text-app-muted">표시할 미분류 직업이 없습니다.</p>
              )}
            </>
          )}
        </section>
      </div>
      {selectedJob && snapshot && (
        <JobDetailPanel
          edit={edit}
          taxonomy={catalog}
          canOpenEditor={editableIds.has(selectedJob.jobId)}
          editorAvailable={snapshot.editorAvailable}
          selectedGroup={selectedGroup}
          selectedJob={selectedJob}
          weaponTypes={snapshot.weaponTypes}
          onClose={() => openRow('')}
          onOpenEditor={() => openEditor(selectedJob.jobId)}
        />
      )}
      {promoting.length > 0 && catalog.catalog && (
        <PromoteJobsDialog
          jobs={promoting}
          taxonomy={catalog}
          promotedClasses={catalog.catalog.promotedClasses}
          saving={catalog.saving}
          error={catalog.error}
          onClose={() => setPromoting([])}
          onPromote={async (request) => {
            const success = await catalog.promote(request)
            if (success) unclassifiedSelection.clear()
            return success
          }}
        />
      )}
      {catalog.undo && <UndoToast message={catalog.undo.message} onUndo={catalog.undo.run} />}
    </div>
  )
}
