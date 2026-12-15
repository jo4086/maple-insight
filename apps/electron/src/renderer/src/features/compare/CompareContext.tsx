import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'

import type { ContextRequest, ContextResponse, Reference } from '../../../../shared/compare-context'
import type { RawDataComparison, RawDataRecord } from '../../../../shared/raw-data-diff'

import { useCompareSplitHandle } from './compare-split'
import { VersionLabel } from './compare-versions'
import type { ResultItem } from './CompareResultModel'
import { ReferenceLabels } from './reference-labels'
import { versionColumns, type VersionColumn } from './version-columns'

function references(
  items: (ResultItem | { kind: 'preview'; record: RawDataRecord })[]
): Reference[] {
  const refs: Reference[] = []
  for (const item of items) {
    const records =
      item.kind === 'modify'
        ? [item.change.before ?? item.change.identity, item.change.after ?? item.change.identity]
        : [item.record]
    for (const record of records) {
      for (const field of ['jobID', 'skillID'] as const) {
        const value = record[field]
        if (typeof value === 'string' || typeof value === 'number')
          refs.push({ field, id: String(value), deleted: item.kind === 'delete' })
      }
    }
    if (item.kind === 'modify') {
      for (const { field, before, after } of item.change.fields) {
        if (field !== 'jobID' && field !== 'skillID') continue
        for (const value of [before, after])
          if (value.kind === 'value') refs.push({ field, id: String(value.value), deleted: false })
      }
    }
  }
  return refs
}

export function CompareContext({
  items,
  current,
  result,
  children,
  countsRevision
}: {
  items: (ResultItem | { kind: 'preview'; record: RawDataRecord })[]
  result: Pick<RawDataComparison, 'baseVersion' | 'compareVersion'> | null
  current?: boolean
  children: React.ReactNode
  countsRevision?: string
}): React.JSX.Element {
  const split = useCompareSplitHandle()
  const [detail, setDetail] = useState<Reference>()
  const refs = useMemo(() => references(items), [items])
  const revision = detail?.field === 'jobID' ? countsRevision : undefined
  const request = useMemo<ContextRequest | null>(
    () =>
      result
        ? {
            baseVersion: result.baseVersion,
            compareVersion: result.compareVersion,
            references: refs,
            detail
          }
        : null,
    [result, refs, detail]
  )
  const [state, setState] = useState<{ request: ContextRequest; response?: ContextResponse }>()
  useEffect(() => {
    if (!request) return
    let active = true
    void window.api.readCompareContext(request).then(
      (response) => {
        if (active) setState({ request, response })
      },
      () => {
        if (active) setState({ request })
      }
    )
    return () => {
      active = false
    }
  }, [request, revision])
  const response = state?.request === request ? state?.response : undefined
  const labels = new Map<string, string>()
  const names = state?.request.references === refs ? state.response?.labels : undefined
  refs.forEach((ref, i) => labels.set(JSON.stringify(ref), names?.[i] ?? '…'))
  return (
    <>
      <ReferenceLabels.Provider value={{ labels, select: setDetail }}>
        {children}
      </ReferenceLabels.Provider>
      <aside className="relative min-w-0 border-x border-app-border-strong text-small text-app-text [overflow-wrap:anywhere] xl:h-full xl:min-h-0">
        {split && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="본문과 관련 정보 폭 조절"
            aria-valuenow={split.width}
            tabIndex={0}
            title="드래그해서 폭 조절 · 두 번 누르면 기본 폭"
            className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize outline-none hover:bg-app-accent/30 focus-visible:bg-app-accent/40 xl:block"
            onPointerDown={split.startDrag}
            onKeyDown={split.onKeyDown}
            onDoubleClick={split.reset}
          />
        )}
        <div className="h-full p-4 xl:min-h-0 xl:overflow-y-auto" aria-live="polite">
          <h2 className="section-title mb-4">관련 정보</h2>
          {state?.request === request && !response ? (
            <p>관련 정보를 불러오지 못했습니다.</p>
          ) : detail && !response ? (
            <p>불러오는 중…</p>
          ) : (
            <ContextPanel
              detail={response?.detail}
              columns={
                result?.baseVersion === result?.compareVersion && result
                  ? [{ version: result.baseVersion, side: 'after', current: !!current }]
                  : result
                    ? versionColumns(result.baseVersion, result.compareVersion)
                    : undefined
              }
            />
          )}
        </div>
      </aside>
    </>
  )
}

export function ContextPanel({
  detail,
  columns
}: {
  detail?: ContextResponse['detail']
  columns?: VersionColumn[]
}): React.JSX.Element {
  if (!detail)
    return <p className="text-app-muted">jobID나 skillID를 누르면 관련 정보가 여기에 표시됩니다.</p>
  if (detail.field === 'jobID') {
    const params = new URLSearchParams({ jobId: detail.id })
    if (!detail.advancements.length) params.set('tab', 'unclassified')
    return (
      <div className="grid gap-3">
        <strong>{detail.label}</strong>
        <p>jobID {detail.id}</p>
        {detail.advancements.length > 0 && (
          <div>
            <h3 className="field-label">전직 정보</h3>
            <ul className="divide-y divide-app-border">
              {detail.advancements.map((row) => (
                <li className="py-2" key={row.jobId}>
                  {row.stage}차 · {row.jobId} · {row.name}
                </li>
              ))}
            </ul>
          </div>
        )}
        {detail.counts.length > 0 && (
          <div>
            <h3 className="field-label">파일별 변경 수</h3>
            <dl className="divide-y divide-app-border">
              {detail.counts.map(({ filename, count }) => (
                <div className="flex justify-between gap-1 py-2 text-caption" key={filename}>
                  <dt>{filename}</dt>
                  <dd>{count === null ? '—' : count + '건'}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <Link className="action-secondary" to={'/class?' + params}>
          직업 정보 열기
        </Link>
      </div>
    )
  }
  const params = new URLSearchParams({ jobId: detail.jobId, skillId: detail.id })
  return (
    <div className="grid min-w-0 gap-3">
      <strong>{detail.name}</strong>
      <p>skillID {detail.id}</p>
      <p>
        jobID {detail.jobId || '—'} · {detail.jobLabel}
      </p>
      <p>maxLevel {detail.maxLevel || '—'}</p>
      <div className="border-t border-app-border pt-3">
        <h3 className="field-label">설명 (h)</h3>
        <p className="whitespace-pre-wrap">{detail.h || '—'}</p>
      </div>
      <table className="w-full table-fixed text-left text-caption">
        <caption className="field-label text-left">ms_skillCommon</caption>
        <thead>
          <tr>
            <th>항목</th>
            {columns ? (
              columns.map((column) => (
                <th key={column.side}>
                  <VersionLabel column={column} />
                </th>
              ))
            ) : (
              <>
                <th>이전</th>
                <th>이후</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {detail.common.map((row) => (
            <tr key={row.name} className="border-t border-app-border align-top">
              <td className="py-2">{row.name}</td>
              {(columns?.map((column) => column.side) ?? ['before', 'after']).map((side) => (
                <td className="py-2" key={side}>
                  {(side === 'before' ? row.base : row.compare) ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Link className="action-secondary" to={'/skill?' + params}>
        스킬 정보 열기
      </Link>
    </div>
  )
}
