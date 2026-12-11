import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { isCatalogJobId } from '../../../../../shared/job-catalog'
import type { JobDataSnapshot, JobSummary } from '../../../../../shared/job-data'
import { attachmentTargets, editableJobGroup, emptyJobFilters, jobEditPath } from '../job-model'
import { BulkActionBar } from '../list/BulkActionBar'
import { ClassJobTable } from '../list/ClassJobTable'
import { buildUnclassifiedJobRows, visibleUnclassifiedRows } from '../list/job-list-model'
import { JobListToolbar } from '../list/JobListToolbar'
import { PromoteJobsDialog } from '../list/PromoteJobsDialog'
import { UnclassifiedJobTable } from '../list/UnclassifiedJobTable'
import { UndoToast } from '../list/UndoToast'
import { useJobCatalog } from '../list/use-job-catalog'
import { useRowSelection } from '../list/use-row-selection'

import { editorEntries } from './editor-index-model'

type Props = {
  snapshot: JobDataSnapshot | null
  error: string
  version: string
  onGroupsChanged: () => void
}

export function JobEditorLists({
  snapshot,
  error,
  version,
  onGroupsChanged
}: Props): React.JSX.Element {
  const navigate = useNavigate()
  const [filters, setFilters] = useState(emptyJobFilters)
  const [showHidden, setShowHidden] = useState(true)
  const [promoting, setPromoting] = useState<JobSummary[]>([])
  const {
    catalog,
    databaseTaxonomy,
    error: catalogError,
    canSetHidden,
    setHidden,
    undo,
    promote,
    addOption,
    demote,
    saving
  } = useJobCatalog(version, onGroupsChanged, snapshot?.taxonomy)
  useEffect(() => {
    setPromoting([])
  }, [version])

  const entries = useMemo(() => snapshot && editorEntries(snapshot), [snapshot])
  const allFallback = useMemo(
    () => buildUnclassifiedJobRows(entries?.fallback ?? [], catalog?.hiddenJobIds ?? []),
    [entries, catalog]
  )
  const query = filters.search.trim().toLocaleLowerCase()
  const matches = ({ jobId, jobName }: JobSummary): boolean =>
    jobId.toLocaleLowerCase().includes(query) ||
    jobName.toLocaleLowerCase().includes(query) ||
    entries?.classKeys.get(jobId)?.toLocaleLowerCase().includes(query) === true

  const formal = entries?.formal.filter(matches) ?? []
  const fallback = visibleUnclassifiedRows(allFallback.filter(matches), showHidden)
  const classSelection = useRowSelection(
    version,
    formal.map(({ jobId }) => jobId)
  )
  const fallbackSelection = useRowSelection(
    version,
    fallback.map(({ jobId }) => jobId)
  )
  const selectedIds = fallbackSelection.selectedIds.filter(isCatalogJobId)
  const canPromote = (id: string): boolean => canSetHidden && !entries?.linkedIds.has(id)
  const selectedPromotionRows = fallback.filter(({ jobId }) => selectedIds.includes(jobId))
  const canOpen = Boolean(snapshot)
  const editable = new Set(
    snapshot?.jobs
      .filter(({ jobId }) => editableJobGroup(snapshot, jobId))
      .map(({ jobId }) => jobId)
  )
  const openEditor = (jobId: string): void => {
    if (editable.has(jobId)) navigate(jobEditPath(jobId))
  }

  return (
    <div className="mt-5 min-w-0">
      <JobListToolbar
        filters={filters}
        hiddenCount={allFallback.filter(({ hidden }) => hidden).length}
        searchOnly
        searchPlaceholder="대표 직업 ID 또는 이름 검색"
        showHidden={showHidden}
        onFiltersChange={setFilters}
        onShowHiddenChange={setShowHidden}
      />
      {catalogError && (
        <p
          className="my-3 rounded-md border border-app-danger-border bg-app-danger-bg p-3 text-small text-app-danger"
          role="alert"
        >
          {catalogError}
        </p>
      )}
      {error ? (
        <div
          className="rounded-lg border border-app-danger-border bg-app-danger-bg p-4 text-body text-app-danger"
          role="alert"
        >
          {error} 다시 진입하거나 현재 버전을 확인하세요.
        </div>
      ) : !snapshot ? (
        <p className="text-body text-app-muted">직업 목록을 불러오는 중입니다.</p>
      ) : !formal.length && !fallback.length ? (
        <div className="rounded-lg border border-app-border bg-app-surface p-8 text-center text-body text-app-muted">
          {filters.search ? '검색 결과가 없습니다.' : '편집할 직업이 없습니다.'}
        </div>
      ) : (
        <div className="mt-5 grid min-w-0 gap-7">
          {formal.length > 0 && (
            <section aria-labelledby="representative-jobs-heading" className="min-w-0">
              <h2 className="section-title mb-2" id="representative-jobs-heading">
                {version} 최종 전직 대표
              </h2>
              <BulkActionBar
                count={classSelection.selectedIds.length}
                onClear={classSelection.clear}
              />
              <ClassJobTable
                canDemote={canSetHidden}
                onDemote={demote}
                canEdit={(jobId) => editable.has(jobId)}
                canOpen={canOpen}
                headingId="representative-jobs-heading"
                rowLabels={entries?.labels}
                rows={formal}
                selection={classSelection}
                onEdit={({ jobId }) => openEditor(jobId)}
                onOpen={openEditor}
              />
            </section>
          )}
          {fallback.length > 0 && (
            <section aria-labelledby="fallback-jobs-heading" className="min-w-0">
              <h2 className="section-title" id="fallback-jobs-heading">
                미분류 · 기존 작업본
              </h2>
              <p className="mb-3 text-small text-app-muted">
                미분류 직업은 정식 직업으로 올린 뒤 편집할 수 있습니다.
              </p>
              <BulkActionBar
                count={fallbackSelection.selectedIds.length}
                hiddenActions={{
                  disabled: !canSetHidden || !selectedIds.length,
                  onHide: () => void setHidden(selectedIds, true, !showHidden),
                  onShow: () => void setHidden(selectedIds, false)
                }}
                promoteAction={{
                  disabled:
                    selectedPromotionRows.length !== fallbackSelection.selectedIds.length ||
                    !selectedPromotionRows.every(({ jobId }) => canPromote(jobId)),
                  run: () => setPromoting(selectedPromotionRows)
                }}
                onClear={fallbackSelection.clear}
              />
              <UnclassifiedJobTable
                canOpen={false}
                canSetHidden={canSetHidden}
                canPromote={canPromote}
                onPromote={setPromoting}
                headingId="fallback-jobs-heading"
                rowLabels={entries?.labels}
                rows={fallback}
                selection={fallbackSelection}
                onOpen={openEditor}
                onToggleHidden={({ jobId, hidden }) =>
                  void setHidden([jobId], !hidden, !hidden && !showHidden)
                }
              />
            </section>
          )}
        </div>
      )}
      {promoting.length > 0 && catalog && (
        <PromoteJobsDialog
          jobs={promoting}
          availableJobs={snapshot?.jobs}
          promotedClasses={catalog.promotedClasses}
          taxonomy={{ catalog, addOption, databaseTaxonomy }}
          databaseClasses={attachmentTargets(snapshot?.jobGroups ?? [])}
          saving={saving}
          error={catalogError}
          onClose={() => setPromoting([])}
          onPromote={async (request) => {
            const success = await promote(request)
            if (success) fallbackSelection.clear()
            return success
          }}
        />
      )}
      {undo && <UndoToast message={undo.message} onUndo={undo.run} />}
    </div>
  )
}
