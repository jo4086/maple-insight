export type VersionColumn = { version: string; side: 'before' | 'after'; current: boolean }

/** 두 버전을 항상 오래된 버전 → 최신 버전 순으로 놓는다. 비교 대상(target)이 현재 버전이다. */
export function versionColumns(base: string, target: string): [VersionColumn, VersionColumn] {
  const before: VersionColumn = { version: base, side: 'before', current: false }
  const after: VersionColumn = { version: target, side: 'after', current: true }
  return base.localeCompare(target, undefined, { numeric: true }) <= 0
    ? [before, after]
    : [after, before]
}
