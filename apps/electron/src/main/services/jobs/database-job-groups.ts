import { compareJobIds, type JobCatalog } from '../../../shared/job-catalog'
import type { JobGroup, JobSummary } from '../../../shared/job-data'
import { weaponClassGroups } from '../../../shared/job-weapons'

import type { DatabaseJobClass, JobClassDatabase } from './job-db-repository'
import { mergePromotedJobGroups } from './promoted-job-groups'

export function databaseJobMetadata(
  row: DatabaseJobClass,
  database: JobClassDatabase
): NonNullable<JobGroup['databaseMetadata']> {
  return {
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
  if (!database || !active.length) {
    return {
      jobGroups: byRepresentativeJobId(
        mergePromotedJobGroups(jobs, fallback(), catalog.promotedClasses)
      ),
      databaseFallback: true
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
    jobGroups: byRepresentativeJobId(mergePromotedJobGroups(jobs, groups, catalog.promotedClasses)),
    databaseFallback: false
  }
}

// The DB returns classes by key; screens list them by the stage-4 jobID like the game does.
function byRepresentativeJobId(groups: JobGroup[]): JobGroup[] {
  return [...groups].sort((a, b) => compareJobIds(a.representativeJobId, b.representativeJobId))
}
