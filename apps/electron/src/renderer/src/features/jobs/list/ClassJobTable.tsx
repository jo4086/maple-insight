import { ArrowDown, Check, Lock, LockOpen, Pencil } from 'lucide-react'

import { jobCatalogEntry } from '../../../../../shared/job-catalog'
import { describeConfirmationMissing } from '../../../../../shared/job-db'
import { selectingText } from '../../../shared/lib/text-selection'

import { ColumnResizeHandle } from './ColumnResizeHandle'
import type { ClassJobRow } from './job-list-model'
import { JobRowName } from './JobRowName'
import { RowCheckbox } from './RowCheckbox'
import { useFillColumnWidths } from './use-column-widths'
import type { RowSelection } from './use-row-selection'

type Props = {
  rows: ClassJobRow[]
  selection: RowSelection
  selectedId?: string
  headingId?: string
  canOpen?: boolean
  rowLabels?: ReadonlyMap<string, readonly string[]>
  onOpen: (id: string) => void
  canEdit: (id: string) => boolean
  onEdit: (row: ClassJobRow) => void
  canDemote: boolean
  onDemote: (classKey: string) => void
  canConfirm: boolean
  pendingConfirmations?: Record<string, boolean>
  onAcknowledge?: (id: string) => void
  onConfirmation: (classKey: string, confirmed: boolean | null) => void
}

const CHECKBOX_WIDTH = 32
const columns = [
  'jobID',
  '최종직업명',
  '소속군',
  '직군',
  '주스탯',
  '부스탯',
  '주무기',
  '보조무기',
  '연결 jobID',
  '정식 상태',
  '편집'
] as const
/** 최종직업명 takes the width the other columns leave. */
const NAME_COLUMN = 1

/** Marks a cell's content so its natural width sets the column's default width. */
function Fit({ column, children }: { column: number; children: React.ReactNode }) {
  return <span data-cell-content={column}>{children}</span>
}

export function ClassJobTable({
  rows,
  selection,
  selectedId,
  headingId = 'grouped-job-heading',
  canOpen = true,
  rowLabels,
  onOpen,
  canEdit,
  onEdit,
  canDemote,
  onDemote,
  canConfirm,
  pendingConfirmations,
  onAcknowledge,
  onConfirmation
}: Props): React.JSX.Element {
  const layout = useFillColumnWidths({
    storageKey: 'job-list-formal-column-widths',
    count: columns.length,
    flexIndex: NAME_COLUMN,
    leadingWidth: CHECKBOX_WIDTH,
    measureKey: rows
  })
  const { widths } = layout
  return (
    <div className="overflow-x-auto" ref={layout.containerRef}>
      <table
        ref={layout.tableRef}
        aria-labelledby={headingId}
        className="table-fixed border-collapse text-left text-small"
        style={{ width: layout.tableWidth }}
      >
        <colgroup>
          <col style={{ width: CHECKBOX_WIDTH }} />
          {widths.map((width, index) => (
            <col key={columns[index]} style={{ width }} />
          ))}
        </colgroup>
        <thead className="border-b border-app-border bg-app-surface-2 text-caption text-app-muted">
          <tr>
            <th className="text-center" scope="col">
              <RowCheckbox
                checked={selection.all}
                disabled={!rows.length}
                indeterminate={selection.indeterminate}
                label="정식 직업 전체 선택"
                onChange={selection.toggleAll}
              />
            </th>
            {columns.map((label, index) => (
              <th
                className="relative px-2 py-2 whitespace-nowrap nth-last-[-n+2]:text-center"
                key={label}
                scope="col"
              >
                <span data-column-label>{label}</span>
                {layout.resizable(index) && (
                  <ColumnResizeHandle
                    label={label}
                    width={widths[index]}
                    onBegin={layout.beginResize}
                    onReset={() => layout.reset(index)}
                    onResize={(delta) => layout.resize(index, delta)}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { jobId, jobName, affiliation, classGroup, linkedJobIds } = row
            const visibleId = row.representativeUnavailable ? '' : jobId
            const appClass = row.source === 'catalog' || row.appClass
            const pendingConfirmation =
              pendingConfirmations && jobCatalogEntry(pendingConfirmations, row.classKey)
            const missing = describeConfirmationMissing(row.confirmationMissing)
            const confirmationLabel = row.confirmed ? '확정 해제' : '정식 확정'
            const ConfirmationIcon = row.confirmed ? LockOpen : Check
            const actionClass =
              'inline-grid size-8 place-items-center rounded text-app-muted enabled:hover:bg-app-surface-hover enabled:hover:text-app-accent disabled:opacity-60'
            const demoteLabel = `${jobName} 내리기`
            const editable = canEdit(jobId)
            const active = selectedId === jobId
            return (
              <tr
                className={`border-b border-app-border ${canOpen ? 'cursor-pointer' : ''} ${active ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover'}`}
                key={row.classKey}
                onClick={(event) => {
                  if (
                    canOpen &&
                    !selectingText() &&
                    !(event.target as Element).closest('input, [data-row-action]')
                  ) {
                    onOpen(jobId)
                  }
                }}
              >
                <td className="text-center">
                  <RowCheckbox
                    checked={selection.ids.has(jobId)}
                    label={`${jobName} ${visibleId} 선택`}
                    onChange={() => selection.toggle(jobId)}
                  />
                </td>
                <td className="px-2 py-2 font-mono whitespace-nowrap">
                  <Fit column={0}>{visibleId || '—'}</Fit>
                </td>
                <td className="px-2 py-2">
                  <JobRowName
                    disabled={!canOpen}
                    expanded={selectedId === undefined ? undefined : active}
                    jobId={visibleId}
                    jobName={jobName}
                    labels={rowLabels?.get(jobId)}
                  />
                  {row.renamed?.map(({ jobId: id, oldName, jobName: newName }) => (
                    <button
                      key={id}
                      data-row-action
                      className="mr-2 text-caption font-semibold text-app-warning underline"
                      disabled={!onAcknowledge}
                      title={`${id} · ${oldName} → ${newName}`}
                      onClick={() => onAcknowledge?.(id)}
                    >
                      확인 필요 · {id}
                    </button>
                  ))}
                  {row.removed && (
                    <div className="text-caption text-app-danger">
                      이 버전에 없는 jobID · {row.removed.join(', ')}
                    </div>
                  )}
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={2}>{affiliation}</Fit>
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={3}>{classGroup}</Fit>
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={4}>{row.mainStat}</Fit>
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={5}>{row.subStat}</Fit>
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={6}>{row.primaryWeapon}</Fit>
                </td>
                <td className="truncate px-2 py-2 text-app-muted">
                  <Fit column={7}>{row.secondaryWeapon}</Fit>
                </td>
                <td className="overflow-hidden px-2 py-2">
                  <div className="inline-flex gap-1 align-middle" data-cell-content={8}>
                    {linkedJobIds.slice(0, 6).map((id) => (
                      <code
                        className="rounded bg-app-surface-2 px-1 font-mono text-micro text-app-muted"
                        key={id}
                      >
                        {id}
                      </code>
                    ))}
                    {linkedJobIds.length > 6 && <span>+{linkedJobIds.length - 6}</span>}
                    {!linkedJobIds.length && '—'}
                  </div>
                </td>
                <td className="text-center">
                  <span
                    className="inline-flex items-center gap-1 whitespace-nowrap"
                    data-cell-content={9}
                  >
                    {row.confirmed ? (
                      <span
                        className="inline-grid size-8 place-items-center text-app-muted"
                        title="정식 확정"
                      >
                        <Lock aria-label="정식 확정" role="img" size={16} strokeWidth={1.75} />
                      </span>
                    ) : (
                      <button
                        aria-label={demoteLabel}
                        data-row-action
                        className={actionClass}
                        disabled={!appClass || !canDemote || pendingConfirmation !== undefined}
                        type="button"
                        onClick={() => onDemote(row.classKey)}
                      >
                        <ArrowDown aria-hidden="true" size={16} strokeWidth={1.75} />
                      </button>
                    )}
                    {pendingConfirmation !== undefined ? (
                      <button
                        type="button"
                        className="action-secondary"
                        data-row-action
                        disabled={!canDemote}
                        onClick={() => onConfirmation(row.classKey, null)}
                      >
                        {pendingConfirmation ? '확정 대기' : '해제 대기'} 취소
                      </button>
                    ) : (
                      appClass && (
                        <span
                          title={
                            !row.confirmed && missing
                              ? `필수 정보 누락 · ${missing}`
                              : confirmationLabel
                          }
                        >
                          <button
                            aria-label={`${jobName} ${confirmationLabel}`}
                            data-row-action
                            className={actionClass}
                            disabled={!canConfirm || (!row.confirmed && Boolean(missing))}
                            type="button"
                            onClick={() => onConfirmation(row.classKey, !row.confirmed)}
                          >
                            <ConfirmationIcon aria-hidden="true" size={16} strokeWidth={1.75} />
                          </button>
                        </span>
                      )
                    )}
                  </span>
                </td>
                <td className="text-center">
                  <button
                    data-cell-content={10}
                    aria-label={`${jobName} 편집`}
                    className="inline-grid size-8 place-items-center rounded text-app-muted hover:bg-app-surface-hover hover:text-app-accent disabled:opacity-40"
                    data-row-action
                    disabled={!editable}
                    type="button"
                    onClick={() => onEdit(row)}
                  >
                    <Pencil aria-hidden="true" size={16} strokeWidth={1.75} />
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!rows.length && (
        <p className="py-4 text-small text-app-muted">표시할 정식 직업이 없습니다.</p>
      )}
    </div>
  )
}
