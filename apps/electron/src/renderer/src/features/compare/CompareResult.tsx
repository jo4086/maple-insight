import { Fragment, useContext, type ReactNode } from 'react'

import type {
  RawDataComparison,
  RawDataFieldValue as FieldValue,
  RawDataModifiedRecord,
  RawDataRecord,
  RawDataValue as JsonValue
} from '../../../../shared/raw-data-diff'

import { VersionLabel } from './compare-versions'
import { formatValue, type ResultItem } from './CompareResultModel'
import { ReferenceLabels } from './reference-labels'
import { versionColumns, type VersionColumn } from './version-columns'

export function ResultHeader({ result }: { result: RawDataComparison }): React.JSX.Element {
  return (
    <div className="min-w-0">
      <strong className="block break-all font-mono text-small text-app-text">
        {result.filename}
      </strong>
      <span className="mt-1 block break-all text-caption text-app-muted">
        {result.baseVersion} → {result.compareVersion}
      </span>
    </div>
  )
}

export function ResultCard({
  item,
  baseVersion,
  compareVersion
}: {
  item: ResultItem
  baseVersion: string
  compareVersion: string
}): React.JSX.Element {
  const columns = versionColumns(baseVersion, compareVersion)
  if (item.kind === 'modify') return <ModifyCard change={item.change} columns={columns} />
  const deleted = item.kind === 'delete'
  const owner = columns.find((column) => column.side === (deleted ? 'before' : 'after'))!
  return (
    <article
      className={`relative min-w-0 rounded-app border bg-app-input p-4 ${
        deleted ? 'border-app-danger-border' : 'border-app-accent-border'
      }`}
    >
      <span
        className={`absolute top-2 right-3 flex items-center gap-2 text-caption ${
          deleted ? 'text-app-danger' : 'text-app-accent'
        }`}
      >
        {deleted ? '삭제' : '추가'}
        <VersionLabel column={owner} />
      </span>
      <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-caption text-app-text">
        {renderJson(item.record, [], new Set(), deleted)}
      </pre>
    </article>
  )
}

function ModifyCard({
  change,
  columns
}: {
  change: RawDataModifiedRecord
  columns: [VersionColumn, VersionColumn]
}): React.JSX.Element {
  const records = {
    before: change.before ?? fallbackRecord(change, 'before'),
    after: change.after ?? fallbackRecord(change, 'after')
  }
  const changedPaths = getChangedLeafPaths(change)

  return (
    <article className="@container min-w-0 rounded-app border border-app-warning-border bg-app-input p-3">
      <div className="grid min-w-0 gap-x-3 gap-y-1 @[720px]:grid-flow-col @[720px]:grid-cols-2 @[720px]:grid-rows-[auto_1fr]">
        {columns.map((column, index) => (
          <Fragment key={column.side}>
            <div className="flex items-center justify-between gap-2 px-1">
              <VersionLabel column={column} />
              {index === 1 && <span className="text-caption text-app-warning">수정</span>}
            </div>
            <JsonCodeBox
              label={column.version}
              record={records[column.side]}
              changedPaths={changedPaths[column.side]}
            />
          </Fragment>
        ))}
      </div>
    </article>
  )
}

function fallbackRecord(change: RawDataModifiedRecord, side: 'before' | 'after'): RawDataRecord {
  const record: Record<string, JsonValue> = { ...change.identity }
  for (const field of change.fields) {
    const value = field[side]
    if (value.kind === 'value') {
      Object.defineProperty(record, field.field, {
        value: value.value,
        enumerable: true,
        configurable: true,
        writable: true
      })
    }
  }
  return record
}

function JsonCodeBox({
  label,
  record,
  changedPaths
}: {
  label: string
  record: RawDataRecord
  changedPaths: ReadonlySet<string>
}): React.JSX.Element {
  return (
    <pre
      aria-label={label}
      className="h-full min-w-0 overflow-x-auto whitespace-pre-wrap break-all rounded-app border border-app-border bg-app-surface p-3 font-mono text-caption text-app-text"
    >
      {renderJson(record, [], changedPaths)}
    </pre>
  )
}

function renderJson(
  value: JsonValue,
  path: readonly (string | number)[],
  changedPaths: ReadonlySet<string>,
  deleted = false,
  depth = 0
): ReactNode {
  if (Array.isArray(value)) {
    if (value.length === 0) return highlightChangedValue('[]', path, changedPaths)
    return (
      <>
        {'['}
        {value.map((item, index) => (
          <Fragment key={index}>
            {'\n'}
            {indent(depth + 1)}
            {renderJson(item, [...path, index], changedPaths, deleted, depth + 1)}
            {index < value.length - 1 ? ',' : ''}
          </Fragment>
        ))}
        {'\n'}
        {indent(depth)}
        {']'}
      </>
    )
  }

  if (isRecord(value)) {
    const entries = Object.entries(value)
    if (entries.length === 0) return highlightChangedValue('{}', path, changedPaths)
    return (
      <>
        {'{'}
        {entries.map(([key, item], index) => (
          <Fragment key={key}>
            {'\n'}
            {indent(depth + 1)}
            {formatValue(key)}: {renderJson(item, [...path, key], changedPaths, deleted, depth + 1)}
            {index < entries.length - 1 ? ',' : ''}
            {depth === 0 &&
              (key === 'jobID' || key === 'skillID') &&
              (typeof item === 'number' || typeof item === 'string') && (
                <ReferenceButton field={key} id={String(item)} deleted={deleted} />
              )}
          </Fragment>
        ))}
        {'\n'}
        {indent(depth)}
        {'}'}
      </>
    )
  }

  return highlightChangedValue(formatValue(value), path, changedPaths)
}

function highlightChangedValue(
  text: string,
  path: readonly (string | number)[],
  changedPaths: ReadonlySet<string>
): ReactNode {
  if (!changedPaths.has(pathKey(path))) return text
  return (
    <mark
      className="rounded-app bg-app-warning-bg text-app-text underline decoration-app-warning underline-offset-2"
      data-changed="true"
    >
      {text}
    </mark>
  )
}

function getChangedLeafPaths(change: RawDataModifiedRecord): {
  before: ReadonlySet<string>
  after: ReadonlySet<string>
} {
  const before = new Set<string>()
  const after = new Set<string>()

  for (const field of change.fields) {
    collectChangedLeafPaths(field.before, field.after, [field.field], before, after)
  }

  return { before, after }
}

function collectChangedLeafPaths(
  before: FieldValue,
  after: FieldValue,
  path: readonly (string | number)[],
  beforePaths: Set<string>,
  afterPaths: Set<string>
): void {
  if (
    before.kind === 'value' &&
    after.kind === 'value' &&
    formatValue(before.value) === formatValue(after.value)
  ) {
    return
  }

  if (before.kind === 'value' && after.kind === 'value') {
    const beforeValue = before.value
    const afterValue = after.value

    if (Array.isArray(beforeValue) && Array.isArray(afterValue)) {
      const length = Math.max(beforeValue.length, afterValue.length)
      for (let index = 0; index < length; index += 1) {
        collectChangedLeafPaths(
          fieldValue(beforeValue, index),
          fieldValue(afterValue, index),
          [...path, index],
          beforePaths,
          afterPaths
        )
      }
      return
    }

    if (isRecord(beforeValue) && isRecord(afterValue)) {
      const keys = new Set([...Object.keys(beforeValue), ...Object.keys(afterValue)])
      for (const key of keys) {
        collectChangedLeafPaths(
          fieldValue(beforeValue, key),
          fieldValue(afterValue, key),
          [...path, key],
          beforePaths,
          afterPaths
        )
      }
      return
    }
  }

  if (before.kind === 'value') markLeafPaths(before.value, path, beforePaths)
  if (after.kind === 'value') markLeafPaths(after.value, path, afterPaths)
}

function markLeafPaths(
  value: JsonValue,
  path: readonly (string | number)[],
  paths: Set<string>
): void {
  if (Array.isArray(value)) {
    if (value.length === 0) paths.add(pathKey(path))
    value.forEach((item, index) => markLeafPaths(item, [...path, index], paths))
    return
  }
  if (isRecord(value)) {
    const entries = Object.entries(value)
    if (entries.length === 0) paths.add(pathKey(path))
    for (const [key, item] of entries) {
      markLeafPaths(item, [...path, key], paths)
    }
    return
  }
  paths.add(pathKey(path))
}

function fieldValue(
  value: readonly JsonValue[] | Readonly<Record<string, JsonValue>>,
  key: number | string
): FieldValue {
  if (typeof key === 'number') {
    return key in value ? { kind: 'value', value: value[key] } : { kind: 'absent' }
  }
  return Object.prototype.hasOwnProperty.call(value, key)
    ? { kind: 'value', value: value[key] }
    : { kind: 'absent' }
}

function isRecord(value: JsonValue): value is Readonly<Record<string, JsonValue>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function pathKey(path: readonly (string | number)[]): string {
  return JSON.stringify(path)
}

function indent(depth: number): string {
  return '  '.repeat(depth)
}

function ReferenceButton({
  field,
  id,
  deleted
}: {
  field: 'jobID' | 'skillID'
  id: string
  deleted: boolean
}): React.JSX.Element | null {
  const context = useContext(ReferenceLabels)
  if (!context) return null
  const ref = { field, id, deleted }
  return (
    <button
      type="button"
      className="ml-2 font-sans text-micro text-app-accent underline underline-offset-2 focus-visible:outline"
      onClick={() => context.select(ref)}
    >
      {context.labels.get(JSON.stringify(ref))}
    </button>
  )
}

export function PreviewCard({ value }: { value: JsonValue }): React.JSX.Element {
  return (
    <article className="min-w-0 rounded-app border border-app-border bg-app-input p-4">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all font-mono text-caption text-app-text">
        {renderJson(value, [], new Set())}
      </pre>
    </article>
  )
}
