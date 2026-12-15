import { compareJobIds } from '../../../../../shared/job-catalog'
import type {
  JobDraft,
  JobGroup,
  JobSummary,
  WeaponTypeOption
} from '../../../../../shared/job-data'
import { draftForGroup, weaponOptionLabel } from '../job-model'

export function buildClassJobRows(
  groups: JobGroup[],
  drafts: JobDraft[],
  weaponTypes: WeaponTypeOption[] = []
) {
  const weaponsByKey = new Map(weaponTypes.map((option) => [option.key, option]))
  const byId = new Map(drafts.map((draft) => [draft.jobId, draft]))
  return groups.map((group) => {
    const draft =
      byId.get(group.representativeJobId) ??
      draftForGroup({ jobId: group.representativeJobId, jobName: group.representativeName }, group)
    const weaponSummary = ([key, ...others]: readonly string[] = []) => {
      const option = weaponsByKey.get(key)
      const label = option ? weaponOptionLabel(option) : key
      return label ? label + (others.length ? ` +${others.length}` : '') : '—'
    }
    return {
      classKey: group.classKey,
      source: group.source,
      confirmed: group.confirmed ?? group.source === 'taxonomy',
      confirmationMissing: group.confirmationMissing ?? [],
      ...(group.appClass ? { appClass: true } : {}),
      mainStat: draft?.mainStat.trim() || '—',
      subStat: draft?.subStat.trim() || '—',
      primaryWeapon: weaponSummary(draft?.primaryWeapons),
      secondaryWeapon: weaponSummary(draft?.secondaryWeapons),
      jobId: group.representativeJobId,
      ...(group.representativeUnavailable ? { representativeUnavailable: true } : {}),
      jobName: group.representativeName,
      affiliation: draft.affiliation.trim() || '—',
      classGroup: draft.classGroup.join(', ') || '—',
      linkedJobIds: [...new Set(group.advancements.map(({ jobId }) => jobId))]
    }
  })
}

export function buildUnclassifiedJobRows(jobs: JobSummary[], hiddenIds: readonly string[]) {
  const hidden = new Set(hiddenIds)
  return [...jobs]
    .sort((a, b) => compareJobIds(a.jobId, b.jobId))
    .map((job) => ({ ...job, hidden: hidden.has(job.jobId) }))
}

export type ClassJobRow = ReturnType<typeof buildClassJobRows>[number]
export type UnclassifiedJobRow = ReturnType<typeof buildUnclassifiedJobRows>[number]

export function visibleUnclassifiedRows(rows: UnclassifiedJobRow[], showHidden: boolean) {
  return showHidden ? rows : rows.filter((row) => !row.hidden)
}

export function toggleSelection(selected: ReadonlySet<string>, jobId: string): Set<string> {
  const next = new Set(selected)
  if (next.has(jobId)) next.delete(jobId)
  else next.add(jobId)
  return next
}

export function visibleSelection(selected: ReadonlySet<string>, visibleIds: string[]) {
  const selectedIds = visibleIds.filter((id) => selected.has(id))
  return {
    selectedIds,
    all: visibleIds.length > 0 && selectedIds.length === visibleIds.length,
    indeterminate: selectedIds.length > 0 && selectedIds.length < visibleIds.length
  }
}

export function toggleVisibleSelection(
  selected: ReadonlySet<string>,
  visibleIds: string[]
): Set<string> {
  const next = new Set(selected)
  const { all } = visibleSelection(selected, visibleIds)
  for (const id of visibleIds) {
    if (all) next.delete(id)
    else next.add(id)
  }
  return next
}

export function rowPromotionTargets(
  clickedRow: UnclassifiedJobRow,
  visibleRows: UnclassifiedJobRow[],
  selectedIds: readonly string[]
): UnclassifiedJobRow[] {
  if (selectedIds.length < 2 || !selectedIds.includes(clickedRow.jobId)) return [clickedRow]
  const selected = new Set(selectedIds)
  return visibleRows.filter(({ jobId }) => selected.has(jobId))
}
