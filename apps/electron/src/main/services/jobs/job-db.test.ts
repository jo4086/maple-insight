import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { migrateClassGroups } from '../../../shared/job-data'

import {
  addAffiliation,
  addPendingWeaponType,
  addRace,
  attachJobs,
  demoteClass,
  promoteJobs,
  readJobCatalog,
  setJobsHidden
} from './job-catalog'
import { listJobData } from './job-data'
import { applyJobDb, previewJobDb } from './job-db-apply'
import type { JobClassDatabase, JobClassRepository, DatabaseJobClass } from './job-db-repository'

const xenon: DatabaseJobClass = {
  source: 'taxonomy',
  key: 'xenon',
  displayName: '제논',
  englishName: null,
  classGroupKeys: ['thief', 'pirate'],
  affiliationKey: 'resistance',
  raceKey: 'generoid',
  active: true,
  revision: 4,
  mainStats: ['STR', 'DEX', 'LUK'],
  subStats: [],
  advancements: [
    { jobId: '3000', stage: 0 },
    { jobId: '3612', stage: 4 },
    { jobId: '3614', stage: 6 }
  ],
  weapons: []
}
const app: DatabaseJobClass = {
  ...xenon,
  key: 'app-00000000-0000-4000-8000-000000000001',
  source: 'app',
  advancements: [{ jobId: '12345', stage: 4 }]
}
const database: JobClassDatabase = {
  classes: [xenon, app],
  affiliations: [{ key: 'resistance', label: '레지스탕스', sortOrder: 0 }],
  races: [{ key: 'generoid', label: '제네로이드', sortOrder: 0 }]
}
const weapon = {
  key: '00000000-0000-4000-8000-000000000001',
  category: 'weapon' as const,
  part: '제논 전용검',
  englishName: 'Xenon Sword',
  classGroupKeys: ['thief'],
  handType: 'oneHanded',
  weaponConstant: '1.25',
  attackSpeed: 4
}

let dataRoot: string
beforeEach(async () => {
  dataRoot = await mkdtemp(join(tmpdir(), 'job-db-test-'))
})
afterEach(async () => {
  const catalogDirectory = join(dataRoot, '.job-catalog')
  if ((await readdir(dataRoot)).includes('.job-catalog')) {
    const entries = await readdir(catalogDirectory)
    if (entries.includes('backups')) {
      const directory = join(catalogDirectory, 'backups')
      for (const filename of await readdir(directory)) await unlink(join(directory, filename))
      await rmdir(directory)
    }
    if (entries.includes('catalog.json')) await unlink(join(catalogDirectory, 'catalog.json'))
    await rmdir(catalogDirectory)
  }
  await rmdir(dataRoot)
})

describe('DB-backed job groups', () => {
  const repository = {
    findGameJobsByVersion: async () => [
      { jobId: '3614', jobName: '제논 6차' },
      { jobId: '112', jobName: '히어로' }
    ],
    findGlobalWeaponTypes: async () => []
  }
  const snapshotOptions = () => ({
    dataRoot,
    version: '1.2.420',
    environment: 'test' as const,
    repository
  })

  it('keeps active classes with unavailable stage-4 IDs and filters their advancements by version', async () => {
    const result = await listJobData({
      ...snapshotOptions(),
      classRepository: {
        read: async () => ({ ...database, classes: [xenon, { ...app, active: false }] }),
        apply: vi.fn()
      }
    })
    expect(result.databaseFallback).toBe(false)
    expect(result.jobGroups).toHaveLength(1)
    expect(result.jobGroups[0]).toMatchObject({
      classKey: 'xenon',
      representativeJobId: '3612',
      databaseMetadata: {
        classGroup: ['도적', '해적'],
        race: 'generoid',
        mainStat: 'STR, DEX, LUK'
      },
      advancements: [{ stage: 6, jobId: '3614' }]
    })
    expect(result.taxonomy?.race).toEqual(database.races)
  })

  it.each(['empty', 'error'] as const)(
    'falls back to package groups when DB metadata is %s',
    async (reason) => {
      const result = await listJobData({
        ...snapshotOptions(),
        classRepository: {
          async read() {
            if (reason === 'error') throw new Error('offline')
            return { ...database, classes: [] }
          },
          apply: vi.fn()
        }
      })
      expect(result.databaseFallback).toBe(true)
      expect(result.jobGroups).toMatchObject([{ source: 'taxonomy', classKey: 'hero' }])
    }
  )
})

it('migrates empty and single draft group values to label lists', () => {
  expect(migrateClassGroups('')).toEqual([])
  expect(migrateClassGroups('도적')).toEqual(['도적'])
  expect(migrateClassGroups(['도적', '해적'])).toEqual(['도적', '해적'])
})

it('queues shared taxonomy attachments, rejects app ownership conflicts and demotes local or DB app classes', async () => {
  const read = async () => ({
    ...database,
    classes: [
      ...database.classes,
      { ...xenon, key: 'hero', advancements: [{ jobId: '100', stage: 1 as const }] }
    ]
  })
  await expect(
    attachJobs(dataRoot, { classKey: 'hero', stages: [{ jobId: '3000', stage: 0 }] }, read)
  ).resolves.toMatchObject({ pendingAttachments: [{ classKey: 'hero' }] })
  await expect(
    attachJobs(dataRoot, { classKey: app.key, stages: [{ jobId: '3000', stage: 0 }] }, read)
  ).rejects.toThrow('already-promoted')
  await expect(
    attachJobs(dataRoot, { classKey: 'hero', stages: [{ jobId: '12345', stage: 3 }] }, read)
  ).rejects.toThrow('already-promoted')
  await expect(
    attachJobs(dataRoot, { classKey: 'hero', stages: [{ jobId: '200', stage: 0 }] }, read)
  ).rejects.toThrow('stage-taken')
  await expect(demoteClass(dataRoot, 'hero', read)).rejects.toThrow('unknown-class-key')
  const local = await promoteJobs(
    dataRoot,
    {
      displayName: '레테',
      affiliation: '',
      classGroup: [],
      stages: [{ jobId: '19112', stage: 4 }]
    },
    read
  )
  await expect(
    demoteClass(dataRoot, local.promotedClasses[0].classKey, read)
  ).resolves.toMatchObject({ promotedClasses: [], pendingDeactivations: [] })
  await expect(demoteClass(dataRoot, app.key, read)).resolves.toMatchObject({
    pendingDeactivations: [app.key]
  })
})

async function queueJob() {
  await setJobsHidden(dataRoot, { jobIds: ['2222'], hidden: true })
  await addAffiliation(dataRoot, { key: 'demon', label: '데몬' })
  await addRace(dataRoot, { key: 'demon-race', label: '마족' })
  await promoteJobs(dataRoot, {
    displayName: '레테',
    affiliation: '데몬',
    race: 'demon-race',
    classGroup: ['전사'],
    stages: [{ jobId: '19112', stage: 4 }]
  })
}

it('recomputes the preview hash and does not write on staleness or a transaction conflict', async () => {
  await queueJob()
  const directory = join(dataRoot, '.job-catalog')
  const filename = join(directory, 'catalog.json')
  const before = await readFile(filename)
  const apply = vi
    .fn<JobClassRepository['apply']>()
    .mockRejectedValue(new Error('Job class xenon revision is 5, expected 4'))
  const options = { dataRoot, repository: { read: async () => structuredClone(database), apply } }
  const preview = await previewJobDb(options)
  expect(preview.hash).toMatch(/^[a-f0-9]{64}$/)
  expect(await previewJobDb(options)).toEqual(preview)
  await expect(applyJobDb(options, '0'.repeat(64))).rejects.toThrow('미리보기')
  expect(apply).not.toHaveBeenCalled()
  await expect(applyJobDb(options, preview.hash)).rejects.toThrow('revision is 5, expected 4')
  expect(apply).toHaveBeenCalledOnce()
  expect(await readFile(filename)).toEqual(before)
  expect(await readdir(directory)).toEqual(['catalog.json'])
})

it('applies Xenon multi-group edits, pending weapon references, and the catalog in one batch', async () => {
  await queueJob()
  await addPendingWeaponType(dataRoot, weapon, [])
  await attachJobs(
    dataRoot,
    { classKey: 'xenon', stages: [{ jobId: '3600', stage: 1 }] },
    async () => database
  )
  await demoteClass(dataRoot, app.key, async () => database)
  const directory = join(dataRoot, '.job-catalog')
  const before = await readFile(join(directory, 'catalog.json'))
  const apply = vi.fn<JobClassRepository['apply']>().mockResolvedValue([
    {
      ...xenon,
      englishName: 'Xenon',
      revision: 5,
      weapons: [{ slot: 'primary', weaponTypeId: 99n, sortOrder: 0 }]
    }
  ])
  const saveRecord = vi.fn()
  const options = {
    dataRoot,
    repository: { read: async () => database, apply },
    saveRecord,
    readWorkbenches: async () => [
      {
        options: {
          dataRoot,
          version: '1.2.420',
          environment: 'test' as const,
          creatorLocalId: 'tester',
          changeSetId: 'change-set'
        },
        records: [
          {
            recordId: 'record',
            rawIdentity: { jobID: '3612' },
            domain: 'job-metadata' as const,
            operation: 'update' as const,
            beforeSha256: null,
            revision: 8,
            reviewStatus: 'pending' as const,
            createdAt: '',
            updatedAt: '',
            after: {
              englishName: 'Xenon',
              classGroup: ['도적', '해적'],
              affiliation: '레지스탕스',
              race: 'generoid',
              mainStat: 'STR, DEX, LUK',
              subStat: '',
              primaryWeapons: [`pending:${weapon.key}`],
              secondaryWeapons: []
            }
          }
        ]
      }
    ]
  }
  const preview = await previewJobDb(options)
  expect(preview.expectedRevisions).toMatchObject({ xenon: 4, [app.key]: 4 })
  expect(preview.changes).toContainEqual(
    expect.objectContaining({
      kind: 'class',
      name: '레테',
      details: expect.arrayContaining([
        { field: '소속', after: '데몬' },
        { field: '종족', after: '마족' }
      ])
    })
  )
  await expect(applyJobDb(options, preview.hash)).resolves.toEqual({ count: 7 })
  expect(apply).toHaveBeenCalledOnce()
  expect(apply.mock.calls[0][0]).toMatchObject({
    classes: expect.arrayContaining([
      {
        expectedRevision: 0,
        jobClass: expect.objectContaining({
          displayName: '레테',
          affiliationKey: 'demon',
          raceKey: 'demon-race'
        })
      },
      {
        expectedRevision: 4,
        jobClass: expect.objectContaining({
          key: 'xenon',
          classGroupKeys: ['thief', 'pirate'],
          mainStats: ['STR', 'DEX', 'LUK'],
          advancements: expect.arrayContaining([{ jobId: '3600', stage: 1 }]),
          weapons: [{ pendingKey: weapon.key, slot: 'primary', sortOrder: 0 }]
        })
      }
    ]),
    deactivations: [{ key: app.key, expectedRevision: 4 }],
    weaponTypes: [
      { key: weapon.key, weaponType: { attackSpeed: 4, availabilityMode: 'class_groups' } }
    ]
  })
  expect(saveRecord).toHaveBeenCalledWith(
    expect.objectContaining({
      expectedRevision: 8,
      applied: true,
      after: expect.objectContaining({ primaryWeapons: ['99'] })
    })
  )
  expect(await readJobCatalog(dataRoot)).toMatchObject({
    hiddenJobIds: ['2222'],
    promotedClasses: [],
    pendingAttachments: [],
    pendingDeactivations: [],
    customAffiliations: [],
    customRaces: [],
    pendingWeaponTypes: []
  })
  const backups = await readdir(join(directory, 'backups'))
  expect(backups).toHaveLength(1)
  expect(await readFile(join(directory, 'backups', backups[0]))).toEqual(before)
})
