import { Lock, Pencil } from 'lucide-react'

import type { ClassJobRow } from './job-list-model'
import { JobRowName } from './JobRowName'
import { RowCheckbox } from './RowCheckbox'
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
}

const lockedTitle = '패키지 직업은 내릴 수 없습니다'
const headers = ['jobID', '최종직업명', '소속군', '직군', '연결 jobID', '내리기', '편집']

export function ClassJobTable({
  rows,
  selection,
  selectedId,
  headingId = 'grouped-job-heading',
  canOpen = true,
  rowLabels,
  onOpen,
  canEdit,
  onEdit
}: Props): React.JSX.Element {
  return (
    <div className="overflow-x-auto">
      <table
        aria-labelledby={headingId}
        className="w-full min-w-[640px] table-fixed border-collapse text-left text-small"
      >
        <colgroup>
          <col className="w-9" />
          <col className="w-16" />
          <col />
          <col className="w-27" />
          <col className="w-16" />
          <col className="w-[26%]" />
          <col className="w-14" />
          <col className="w-12" />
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
            {headers.map((label) => (
              <th
                className="px-2 py-2 whitespace-nowrap nth-last-[-n+2]:text-center"
                key={label}
                scope="col"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { jobId, jobName, affiliation, classGroup, linkedJobIds } = row
            const editable = canEdit(jobId)
            const active = selectedId === jobId
            return (
              <tr
                className={`border-b border-app-border ${canOpen ? 'cursor-pointer' : ''} ${active ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover'}`}
                key={jobId}
                onClick={(event) => {
                  if (canOpen && !(event.target as Element).closest('input, [data-row-action]')) {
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
                <td className="px-2 py-2 font-mono" title={jobId}>
                  {jobId}
                </td>
                <td className="px-2 py-2">
                  <JobRowName
                    disabled={!canOpen}
                    expanded={selectedId === undefined ? undefined : active}
                    jobId={jobId}
                    jobName={jobName}
                    labels={rowLabels?.get(jobId)}
                  />
                </td>
                <td className="truncate px-2 py-2 text-app-muted" title={affiliation}>
                  {affiliation}
                </td>
                <td className="truncate px-2 py-2 text-app-muted" title={classGroup}>
                  {classGroup}
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap gap-1">
                    {linkedJobIds.map((id) => (
                      <code
                        className="rounded bg-app-surface-2 px-1 font-mono text-micro text-app-muted"
                        key={id}
                      >
                        {id}
                      </code>
                    ))}
                    {!linkedJobIds.length && '—'}
                  </div>
                </td>
                <td className="text-center">
                  <span
                    aria-label={lockedTitle}
                    data-row-action
                    className="inline-flex p-1 text-app-muted"
                    role="img"
                    title={lockedTitle}
                  >
                    <Lock aria-hidden="true" size={16} strokeWidth={1.75} />
                  </span>
                </td>
                <td className="text-center">
                  <button
                    aria-label={`${jobName} 편집`}
                    className="inline-grid size-8 place-items-center rounded text-app-muted hover:bg-app-surface-hover hover:text-app-accent disabled:opacity-40"
                    data-row-action
                    disabled={!editable}
                    title={editable ? `${jobName} 편집` : '편집 작업본을 사용할 수 없습니다'}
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
