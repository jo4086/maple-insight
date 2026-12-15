import type { JobClassChanges, JobClassInput, listJobClasses } from '@maple/db/admin'

import type { TaxonomyOption } from '../../../shared/job-taxonomy-options'

export type DatabaseJobClass = Omit<JobClassInput, 'weapons'> & {
  active: boolean
  confirmedAt: Date | null
  revision: number
  weapons: { weaponTypeId: bigint; slot: 'primary' | 'secondary'; sortOrder: number }[]
}

export type JobClassDatabase = {
  classes: DatabaseJobClass[]
  affiliations: (TaxonomyOption & { sortOrder: number })[]
  races: (TaxonomyOption & { sortOrder: number })[]
}

export type JobClassRepository = {
  read(): Promise<JobClassDatabase>
  apply(batch: JobClassChanges): Promise<DatabaseJobClass[]>
}

function mapClass(row: Awaited<ReturnType<typeof listJobClasses>>[number]): DatabaseJobClass {
  const { advancements, weapons, ...metadata } = row
  return {
    ...metadata,
    source: metadata.source as JobClassInput['source'],
    advancements: advancements.map(({ jobId, stage }) => ({
      jobId,
      stage: stage.toNumber() as JobClassInput['advancements'][number]['stage']
    })),
    weapons: weapons.map(({ weaponTypeId, slot, sortOrder }) => ({
      weaponTypeId,
      slot: slot as DatabaseJobClass['weapons'][number]['slot'],
      sortOrder
    }))
  }
}

export const jobClassRepository: JobClassRepository = {
  async read() {
    const db = await import('@maple/db/admin')
    const [classes, affiliations, races] = await Promise.all([
      db.listJobClasses({ includeInactive: true }),
      db.listJobAffiliations(),
      db.listJobRaces()
    ])
    return { classes: classes.map(mapClass), affiliations, races }
  },
  async apply(batch) {
    const db = await import('@maple/db/admin')
    return (await db.applyJobClassChanges(batch)).map(mapClass)
  }
}
