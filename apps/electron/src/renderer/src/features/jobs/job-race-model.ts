import type { JobCatalog } from '../../../../shared/job-catalog'
import type { JobGroup } from '../../../../shared/job-data'
import { taxonomyOptions, type TaxonomyOption } from '../../../../shared/job-taxonomy-options'

export function effectiveRaceLabel(
  draftRace: string | undefined,
  group: JobGroup | null | undefined,
  catalog?: JobCatalog | null,
  databaseOptions?: TaxonomyOption[]
): string {
  const key = draftRace ?? (group && group.source !== 'taxonomy' ? group.race : '')
  return (
    taxonomyOptions('race', catalog, databaseOptions).find((option) => option.key === key)?.label ??
    '미등록'
  )
}
