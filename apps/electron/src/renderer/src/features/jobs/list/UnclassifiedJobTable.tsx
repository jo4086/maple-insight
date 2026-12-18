import { Eye, EyeOff } from 'lucide-react'

import { isCatalogJobId } from '../../../../../shared/job-catalog'
import { selectingText } from '../../../shared/lib/text-selection'

import { rowPromotionTargets, type UnclassifiedJobRow } from './job-list-model'
import { JobRowName } from './JobRowName'
import { RowCheckbox } from './RowCheckbox'
import type { RowSelection } from './use-row-selection'

type Props = {
  rows: UnclassifiedJobRow[]
  selection: RowSelection
  selectedId?: string
  headingId?: string
  canOpen?: boolean
  rowLabels?: ReadonlyMap<string, readonly string[]>
  canSetHidden: boolean
  canPromote: (id: string) => boolean
  onPromote: (rows: UnclassifiedJobRow[]) => void
  onOpen: (id: string) => void
  onToggleHidden: (row: UnclassifiedJobRow) => void
}

export function UnclassifiedJobTable({
  rows,
  selection,
  selectedId,
  headingId = 'fallback-job-heading',
  canOpen = true,
  rowLabels,
  canSetHidden,
  canPromote,
  onPromote,
  onOpen,
  onToggleHidden
}: Props): React.JSX.Element {
  return (
    <table
      aria-labelledby={headingId}
      className="w-full table-fixed border-collapse text-left text-small"
    >
      <colgroup>
        <col className="w-9" />
        <col className="w-20" />
        <col />
        <col className="w-16" />
        <col className="w-16" />
      </colgroup>
      <thead className="border-b border-app-border bg-app-surface-2 text-caption text-app-muted">
        <tr>
          <th className="text-center" scope="col">
            <RowCheckbox
              checked={selection.all}
              disabled={!rows.length}
              indeterminate={selection.indeterminate}
              label="미분류 전체 선택"
              onChange={selection.toggleAll}
            />
          </th>
          <th className="px-2 py-2" scope="col">
            jobID
          </th>
          <th className="px-2 py-2" scope="col">
            jobName
          </th>
          <th className="px-2 py-2 text-center" scope="col">
            숨기기
          </th>
          <th className="px-2 py-2 text-center" scope="col">
            올리기
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const { jobId, jobName, hidden } = row
          const active = selectedId === jobId
          const Icon = hidden ? EyeOff : Eye
          const action = `${jobName} ${hidden ? '보이기' : '숨기기'}`
          const promotionRows = rowPromotionTargets(row, rows, selection.selectedIds)
          const validId = isCatalogJobId(jobId)
          return (
            <tr
              className={`border-b border-app-border ${canOpen ? 'cursor-pointer' : ''} ${hidden ? 'opacity-60' : ''} ${active ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover'}`}
              key={jobId}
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
                  label={`${jobName} ${jobId} 선택`}
                  onChange={() => selection.toggle(jobId)}
                />
              </td>
              <td className={`truncate px-2 py-2 font-mono ${hidden ? 'line-through' : ''}`}>
                {jobId}
              </td>
              <td className="px-2 py-2">
                <JobRowName
                  disabled={!canOpen}
                  expanded={selectedId === undefined ? undefined : active}
                  jobId={jobId}
                  jobName={jobName}
                  labels={rowLabels?.get(jobId)}
                  hidden={hidden}
                />
              </td>
              <td className="text-center">
                <button
                  aria-label={action}
                  aria-pressed={hidden}
                  className="inline-grid size-8 place-items-center rounded text-app-muted hover:bg-app-surface-hover hover:text-app-accent disabled:opacity-40"
                  data-row-action
                  disabled={!canSetHidden || !validId}

                  type="button"
                  onClick={() => onToggleHidden(row)}
                >
                  <Icon aria-hidden="true" size={16} strokeWidth={1.75} />
                </button>
              </td>
              <td className="text-center">
                <button
                  aria-label={`${jobName} 올리기`}
                  className="inline-flex h-8 items-center rounded px-2 whitespace-nowrap text-app-muted hover:bg-app-surface-hover hover:text-app-accent disabled:opacity-40"
                  data-row-action
                  disabled={
                    !promotionRows.every(({ jobId }) => isCatalogJobId(jobId) && canPromote(jobId))
                  }
                  type="button"
                  onClick={() => onPromote(promotionRows)}
                >
                  올리기
                </button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
