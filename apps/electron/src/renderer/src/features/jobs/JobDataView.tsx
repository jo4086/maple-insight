import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import { isCatalogJobId } from '../../../../shared/job-catalog'
import type { JobDataSnapshot, JobSummary } from '../../../../shared/job-data'
import { taxonomyOptions } from '../../../../shared/job-taxonomy-options'
import { getErrorMessage } from '../../shared/lib/error-message'

import { JobDetailPanel } from './detail/JobDetailPanel'
import { JobNotices } from './detail/JobNotices'
import { useInlineJobEdit } from './detail/use-inline-job-edit'
import {
  attachmentTargets,
  emptyJobFilters,
  editableJobGroup,
  fallbackJobs,
  filterJobGroups,
  filterJobs,
  jobEditPath
} from './job-model'
import { JobDataTabs, type JobDataTab } from './JobDataTabs'
import { JobDbChanges } from './JobDbChanges'
import { BulkActionBar } from './list/BulkActionBar'
import { ClassJobTable } from './list/ClassJobTable'
import {
  missingGameDataNotice,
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
import { useStoredFlag } from './list/use-stored-flag'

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
  // A link from the comparison view opens with its jobID selected.
  const [linkedJobId] = useState(() => searchParams.get('jobId') ?? '')
  const [selectedId, setSelectedId] = useState(linkedJobId)
  const [filters, setFilters] = useState(emptyJobFilters)
  const [showHidden, setShowHidden] = useStoredFlag('job-list-show-hidden', true)
  const [error, setError] = useState('')
  const [attaching, setAttaching] = useState(false)
  const [promoting, setPromoting] = useState<JobSummary[]>([])
  const [catalogRevision, setCatalogRevision] = useState(0)
  const reloadGroups = () => setCatalogRevision((revision) => revision + 1)
  const catalog = useJobCatalog(version, reloadGroups, snapshot?.taxonomy)
  const pendingCount = catalog.catalog
    ? catalog.catalog.promotedClasses.length +
      catalog.catalog.pendingAttachments.length +
      catalog.catalog.pendingDeactivations.length +
      Object.keys(catalog.catalog.pendingConfirmations).length +
      Object.keys(catalog.catalog.pendingKeyChanges).length +
      catalog.catalog.customAffiliations.length +
      catalog.catalog.customRaces.length +
      catalog.catalog.pendingWeaponTypes.length
    : 0

  useEffect(() => {
    setSnapshot(null)
    setSelectedId(linkedJobId)
    setFilters(emptyJobFilters())
    setPromoting([])
    setAttaching(false)
  }, [version, linkedJobId])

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
      snapshot?.weaponTypes,
      {
        version,
        changes: snapshot?.jobChanges,
        acknowledged: catalog.catalog?.acknowledgedJobChanges
      }
    )
  }, [groups, snapshot, filters, version, catalog.catalog])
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
  const edit = useInlineJobEdit(
    version,
    selectedId,
    selectedJob,
    snapshot,
    setSnapshot,
    reloadGroups
  )
  const editableIds = new Set(
    snapshot?.jobs
      .filter(({ jobId }) => editableJobGroup(snapshot, jobId))
      .map(({ jobId }) => jobId)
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
      className={`grid h-[calc(100vh-65px)] grid-cols-1 overflow-hidden ${selectedJob ? 'min-[1101px]:grid-cols-[minmax(0,1fr)_420px]' : ''}`}
    >
      <div className="flex min-h-0 min-w-0 flex-col px-4 pt-4 max-[767px]:px-3">
        {snapshot && (
          <JobDbChanges
            dataRevision={snapshot}
            fallbackCount={
              pendingCount + snapshot.drafts.filter(({ pendingDbEdit }) => pendingDbEdit).length
            }
            disabled={catalog.saving || edit.saving || edit.hasInlineChanges}
            onApplied={async () => {
              edit.clearEdit()
              await catalog.refresh()
              setCatalogRevision((revision) => revision + 1)
            }}
          />
        )}
        {snapshot?.missingGameData && (
          <p className="border-b border-app-border py-3 text-small text-app-warning">
            {missingGameDataNotice(version)}
          </p>
        )}
        {snapshot?.comparisonFailed && (
          <p className="py-3 text-small text-app-warning">
            직전 버전과 직업 변화를 비교하지 못했습니다.
          </p>
        )}
        {snapshot?.databaseFallback && (
          <p className="my-3 text-small text-app-warning" role="status">
            DB 직업 정보를 읽지 못해 패키지 기본값을 표시합니다
          </p>
        )}
        <JobNotices version={version} versions={versions} />
        {[error, catalog.error].filter(Boolean).map((message, index) => (
          <p
            className="my-3 rounded-app border border-app-danger-border bg-app-danger-bg p-3 text-small text-app-danger"
            key={index}
            role="alert"
          >
            {message}
          </p>
        ))}
        {!!snapshot?.skippedWorkbenchEdits?.length && (
          <p className="my-3 text-small text-app-warning" role="status">
            대기 편집이 있어 기존 작업본을 옮기지 않은 직업:{' '}
            {snapshot.skippedWorkbenchEdits.join(', ')}
          </p>
        )}
        {!version && <p className="text-small text-app-muted">버전을 선택하세요.</p>}
        {version && !snapshot && !error && (
          <p className="text-small text-app-muted">직업 데이터를 불러오는 중입니다.</p>
        )}
        <div className="shrink-0 border-b border-app-border bg-app-bg pt-3">
          <JobListToolbar
            affiliationOptions={taxonomyOptions(
              'affiliation',
              catalog.catalog,
              snapshot?.taxonomy?.affiliation
            )}
            filters={filters}
            hiddenCount={hiddenCount}
            showHidden={showHidden}
            onFiltersChange={setFilters}
            onShowHiddenChange={setShowHidden}
          />
          {tab === 'unclassified' && groups.some(({ source }) => source === 'database') && (
            <button
              className="action-secondary my-2"
              type="button"
              disabled={!catalog.canSetHidden}
              onClick={() => setAttaching(true)}
            >
              기존 직업에 추가
            </button>
          )}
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
        {/* Only the list scrolls; the toolbar, tabs and bulk bar above stay in place. */}
        <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto pb-8">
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
                onAcknowledge={catalog.canSetHidden ? catalog.acknowledge : undefined}
                onDemote={catalog.demote}
                canConfirm={catalog.canSetHidden && !snapshot.databaseFallback}
                pendingConfirmations={catalog.catalog?.pendingConfirmations}
                onConfirmation={(key, confirmed) => {
                  if (confirmed !== false || window.confirm('이 직업의 정식 확정을 해제할까요?'))
                    catalog.setConfirmation(key, confirmed)
                }}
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
      </div>
      {selectedJob && snapshot && (
        <JobDetailPanel
          edit={edit}
          taxonomy={catalog}
          canOpenEditor={editableIds.has(selectedJob.jobId)}
          selectedGroup={selectedGroup}
          selectedJob={selectedJob}
          weaponTypes={snapshot.weaponTypes}
          onClose={() => openRow('')}
          onOpenEditor={() => openEditor(selectedJob.jobId)}
        />
      )}
      {(attaching || promoting.length > 0) && catalog.catalog && (
        <PromoteJobsDialog
          jobs={promoting}
          availableJobs={snapshot?.jobs}
          startWithAttachment={attaching}
          taxonomy={catalog}
          promotedClasses={catalog.catalog.promotedClasses}
          databaseClasses={attachmentTargets(groups)}
          saving={catalog.saving}
          error={catalog.error}
          onClose={() => {
            setPromoting([])
            setAttaching(false)
          }}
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
