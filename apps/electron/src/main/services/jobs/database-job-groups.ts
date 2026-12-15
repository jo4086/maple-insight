import { compareJobIds, jobCatalogEntry, type JobCatalog } from '../../../shared/job-catalog'
import type { JobGroup, JobSummary } from '../../../shared/job-data'
import { weaponClassGroups } from '../../../shared/job-weapons'

import { jobConfirmationMissing, promotedJobMetadata } from './job-db-fields'
import type { DatabaseJobClass, JobClassDatabase } from './job-db-repository'
import { mergePromotedJobGroups } from './promoted-job-groups'

export function databaseJobMetadata(
  row: DatabaseJobClass,
  database: JobClassDatabase
): NonNullable<JobGroup['databaseMetadata']> {
  return {
    displayName: row.displayName,
    englishName: row.englishName ?? '',
    classGroup: row.classGroupKeys.flatMap((key) => {
      const group = weaponClassGroups.find((group) => group.key === key)
      return group ? [group.label] : []
    }),
    affiliation: database.affiliations.find(({ key }) => key === row.affiliationKey)?.label ?? '',
    race: row.raceKey ?? '',
    mainStat: row.mainStats.join(', '),
    subStat: row.subStats.join(', '),
    primaryWeapons: row.weapons
      .filter(({ slot }) => slot === 'primary')
      .map(({ weaponTypeId }) => String(weaponTypeId)),
    secondaryWeapons: row.weapons
      .filter(({ slot }) => slot === 'secondary')
      .map(({ weaponTypeId }) => String(weaponTypeId))
  }
}

export function databaseJobGroups(
  jobs: JobSummary[],
  database: JobClassDatabase | null,
  catalog: JobCatalog,
  fallback: () => JobGroup[]
): { jobGroups: JobGroup[]; databaseFallback: boolean } {
  const active = database?.classes.filter(({ active }) => active) ?? []
  const databaseFallback = !database || !active.length
  const withConfirmation = (group: JobGroup): JobGroup => {
    const promoted = catalog.promotedClasses.find(({ classKey }) => classKey === group.classKey)
    const before = promoted ? promotedJobMetadata(promoted) : group.databaseMetadata
    const fields =
      promoted?.pendingFields ?? jobCatalogEntry(catalog.pendingEdits, group.classKey)?.fields
    const pendingClassKey = jobCatalogEntry(catalog.pendingKeyChanges, group.classKey)
    const after = before && { ...before, ...fields }
    return {
      ...group,
      ...(promoted ? { attachmentStages: promoted.stages } : {}),
      ...(pendingClassKey ? { pendingClassKey } : {}),
      representativeName: after?.displayName ?? group.representativeName,
      confirmed: group.confirmed ?? group.source === 'taxonomy',
      confirmationMissing: after
        ? jobConfirmationMissing(
            pendingClassKey ?? group.classKey,
            after,
            group.attachmentStages ?? promoted?.stages ?? [],
            [...(database?.affiliations ?? []), ...catalog.customAffiliations]
          )
        : []
    }
  }
  if (databaseFallback) {
    return {
      jobGroups: byRepresentativeJobId(
        mergePromotedJobGroups(jobs, fallback(), catalog.promotedClasses).map(withConfirmation)
      ),
      databaseFallback
    }
  }
  const jobsById = new Map(jobs.map((job) => [job.jobId, job]))
  const groups = active
    .filter(({ key }) => !catalog.pendingDeactivations.includes(key))
    .map((row): JobGroup => {
      const stages = [
        ...row.advancements,
        ...catalog.pendingAttachments
          .filter(({ classKey }) => classKey === row.key)
          .flatMap(({ stages }) => stages)
      ]
      const metadata = databaseJobMetadata(row, database)
      const representative = stages.find(({ stage }) => stage === 4)?.jobId
      return {
        source: 'database',
        appClass: row.source === 'app',
        confirmed: row.confirmedAt != null,
        classKey: row.key,
        representativeJobId: representative ?? row.key,
        representativeUnavailable: !representative || !jobsById.has(representative),
        representativeName: row.displayName,
        affiliation: metadata.affiliation,
        race: metadata.race,
        classGroup: metadata.classGroup,
        databaseMetadata: metadata,
        databaseRevision: row.revision,
        attachmentStages: stages,
        advancements: stages
          .flatMap(({ jobId, stage }) => {
            const job = jobsById.get(jobId)
            return job
              ? [
                  {
                    ...job,
                    stage: stage as JobGroup['advancements'][number]['stage'],
                    requiresReview: false
                  }
                ]
              : []
          })
          .sort((a, b) => a.stage - b.stage)
      }
    })
  return {
    jobGroups: byRepresentativeJobId(
      mergePromotedJobGroups(jobs, groups, catalog.promotedClasses).map(withConfirmation)
    ),
    databaseFallback: false
  }
}

// The DB returns classes by key; screens list them by the stage-4 jobID like the game does.
function byRepresentativeJobId(groups: JobGroup[]): JobGroup[] {
  return [...groups].sort((a, b) => compareJobIds(a.representativeJobId, b.representativeJobId))
}
