import type { JobCatalog } from '../../../../shared/job-catalog'
import type { JobGroup } from '../../../../shared/job-data'
import { defaultRace } from '../../../../shared/job-races'
import { taxonomyOptions } from '../../../../shared/job-taxonomy-options'

export function effectiveRaceLabel(
  draftRace: string | undefined,
  group: JobGroup | null | undefined,
  catalog?: JobCatalog | null
): string {
  const key =
    draftRace ||
    (group?.source === 'catalog' ? group.race : group ? defaultRace(group.classKey) : '')
  return taxonomyOptions('race', catalog).find((option) => option.key === key)?.label ?? '미등록'
}
