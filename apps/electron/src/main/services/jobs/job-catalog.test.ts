import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rmdir,
  stat,
  unlink,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  validateAttachment,
  validatePromotion,
  type PromotedClass,
  type PromoteJobsRequest
} from '../../../shared/job-catalog'
import type { NewWeaponType } from '../../../shared/job-data'

import {
  acknowledgeJobChange,
  addAffiliation,
  addRace,
  addPendingWeaponType,
  attachJobs,
  demoteClass,
  promoteJobs,
  readJobCatalog,
  setJobsHidden
} from './job-catalog'

const request: PromoteJobsRequest = {
  displayName: '레테',
  affiliation: '노바',
  classGroup: ['전사'],
  stages: [
    { jobId: '19000', stage: 0 },
    { jobId: '19112', stage: 4 }
  ]
}

let root: string
let directory: string
let filename: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'maple-job-catalog-'))
  directory = join(root, '.job-catalog')
  filename = join(directory, 'catalog.json')
})

afterEach(async () => {
  if ((await readdir(root)).includes('.job-catalog')) {
    for (const entry of await readdir(directory)) await unlink(join(directory, entry))
    await rmdir(directory)
  }
  await rmdir(root)
})

describe('job catalog', () => {
  it('returns an empty catalog without creating a file', async () => {
    expect(await readJobCatalog(root)).toEqual({
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {},
      pendingEdits: {},
      migratedJobRecords: [],
      pendingAttachments: [],
      pendingDeactivations: [],
      pendingWeaponTypes: [],
      customAffiliations: [],
      customRaces: [],
      hiddenJobIds: [],
      promotedClasses: []
    })
    expect(await readdir(root)).toEqual([])
  })

  it.each([
    '{',
    '{"schemaVersion":2,"hiddenJobIds":[],"promotedClasses":[]}',
    '{"schemaVersion":1,"hiddenJobIds":["123456"],"promotedClasses":[]}',
    '{"schemaVersion":1,"hiddenJobIds":[],"promotedClasses":{}}'
  ])('rejects invalid contents without overwriting: %s', async (contents) => {
    await mkdir(directory)
    await writeFile(filename, contents)
    await expect(readJobCatalog(root)).rejects.toThrow('Invalid job catalog')
    await expect(setJobsHidden(root, { jobIds: ['12005'], hidden: true })).rejects.toThrow(
      'Invalid job catalog'
    )
    expect(await readFile(filename, 'utf8')).toBe(contents)
    expect(await readdir(directory)).toEqual(['catalog.json'])
  })

  it('migrates a v1 catalog only on its next write', async () => {
    await mkdir(directory)
    const contents = JSON.stringify({
      schemaVersion: 1,
      hiddenJobIds: ['12005'],
      promotedClasses: [
        {
          ...request,
          classGroup: '전사',
          classKey: 'app-00000000-0000-4000-8000-000000000000',
          createdAt: '2026-12-10T00:00:00.000Z'
        }
      ]
    })
    await writeFile(filename, contents)
    const catalog = await readJobCatalog(root)
    expect(catalog).toMatchObject({
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {},
      pendingEdits: {},
      migratedJobRecords: [],
      pendingAttachments: [],
      pendingDeactivations: [],
      pendingWeaponTypes: [],
      customAffiliations: [],
      customRaces: [],
      promotedClasses: [{ race: '', classGroup: ['전사'] }]
    })
    expect(await readFile(filename, 'utf8')).toBe(contents)
    const next = await addRace(root, { key: 'demon-race', label: '마족' })
    expect(JSON.parse(await readFile(filename, 'utf8'))).toEqual(next)
  })

  it('reads v5 with empty confirmation and key change queues and preserves pending edits', async () => {
    await mkdir(directory)
    const {
      acknowledgedJobChanges: _acknowledged,
      pendingConfirmations: _confirmations,
      pendingKeyChanges: _keys,
      ...empty
    } = await readJobCatalog(root)
    const legacy = {
      ...empty,
      schemaVersion: 5,
      pendingEdits: { hero: { expectedRevision: 3, fields: { englishName: 'Hero' } } }
    }
    await writeFile(filename, JSON.stringify(legacy))
    expect(await readJobCatalog(root)).toEqual({
      ...legacy,
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {}
    })
    expect(JSON.parse(await readFile(filename, 'utf8'))).toEqual(legacy)
  })

  it('reads v4 as v6 while preserving the existing queues', async () => {
    await mkdir(directory)
    const legacy = {
      schemaVersion: 4,
      hiddenJobIds: ['100'],
      promotedClasses: [],
      pendingAttachments: [{ classKey: 'hero', stages: [{ jobId: '101', stage: 1 }] }],
      pendingDeactivations: [],
      customAffiliations: [],
      customRaces: [],
      pendingWeaponTypes: []
    }
    await writeFile(filename, JSON.stringify(legacy))
    expect(await readJobCatalog(root)).toEqual({
      ...legacy,
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {},
      pendingEdits: {},
      migratedJobRecords: []
    })
    expect(JSON.parse(await readFile(filename, 'utf8'))).toEqual(legacy)
    await setJobsHidden(root, { jobIds: ['101'], hidden: true })
    expect(JSON.parse(await readFile(filename, 'utf8'))).toMatchObject({
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {},
      pendingAttachments: legacy.pendingAttachments,
      pendingEdits: {}
    })
  })

  it.each([
    { hero: { expectedRevision: 0, fields: { englishName: 'Hero' } } },
    { hero: { expectedRevision: 1, fields: { jobName: 'Wrong field' } } },
    { hero: { expectedRevision: 1, fields: { classGroup: '전사' } } }
  ])('rejects malformed v5 pending edits: %j', async (pendingEdits) => {
    const catalog = await readJobCatalog(root)
    await mkdir(directory)
    await writeFile(filename, JSON.stringify({ ...catalog, pendingEdits }))
    await expect(readJobCatalog(root)).rejects.toThrow('Invalid pending job')
  })

  it('migrates v3 promoted classes with empty and single groups into the pending create queue', async () => {
    await mkdir(directory)
    const legacy = {
      schemaVersion: 3,
      hiddenJobIds: [],
      promotedClasses: [
        {
          ...request,
          classGroup: '전사',
          race: '',
          classKey: 'app-00000000-0000-4000-8000-000000000001',
          createdAt: '2026-12-10T00:00:00.000Z'
        },
        {
          ...request,
          classGroup: '',
          race: '',
          classKey: 'app-00000000-0000-4000-8000-000000000002',
          createdAt: '2026-12-10T00:00:00.000Z',
          stages: [{ jobId: '19212', stage: 4 }]
        }
      ],
      customAffiliations: [],
      customRaces: [],
      pendingWeaponTypes: []
    }
    await writeFile(filename, JSON.stringify(legacy))
    const current = await readJobCatalog(root)
    expect(current.schemaVersion).toBe(7)
    expect(current.promotedClasses.map(({ classGroup }) => classGroup)).toEqual([['전사'], []])
    expect(JSON.parse(await readFile(filename, 'utf8'))).toEqual(legacy)
  })

  it('serializes taxonomy additions with promotion and rejects concurrent duplicates', async () => {
    const results = await Promise.allSettled([
      addAffiliation(root, { key: 'demon', label: ' 데몬 ' }),
      addRace(root, { key: 'demon-race', label: '마족' }),
      addRace(root, { key: 'other-demon', label: '마족' }),
      promoteJobs(root, { ...request, affiliation: '데몬', race: 'demon-race' })
    ])
    expect(results.map(({ status }) => status)).toEqual([
      'fulfilled',
      'fulfilled',
      'rejected',
      'fulfilled'
    ])
    expect(await readJobCatalog(root)).toMatchObject({
      customAffiliations: [{ key: 'demon', label: '데몬' }],
      customRaces: [{ key: 'demon-race', label: '마족' }],
      promotedClasses: [{ race: 'demon-race', affiliation: '데몬' }]
    })
    expect(await readdir(directory)).toEqual(['catalog.json'])
  })

  it.each([
    { key: 'adventurer', label: '다른 소속' },
    { key: 'other-nova', label: ' 노바 ' },
    { key: 'Bad_Key', label: '소속' },
    { key: 'invalid-2', label: '소속' },
    { key: 'test', label: ' ' },
    { key: 'test', label: '가'.repeat(21) },
    { key: 'test', label: '테스트', createdAt: 'invalid' }
  ])('rejects invalid affiliation input %j without creating a file', async (option) => {
    await expect(addAffiliation(root, option)).rejects.toThrow()
    expect(await readdir(root)).toEqual([])
  })

  it('rejects persisted duplicate race keys and does not overwrite the catalog', async () => {
    const catalog = await addRace(root, { key: 'demon-race', label: '마족' })
    const contents = JSON.stringify({
      ...catalog,
      customRaces: [...catalog.customRaces, { ...catalog.customRaces[0], label: '다른 종족' }]
    })
    await writeFile(filename, contents)
    await expect(addRace(root, { key: 'another', label: '다른 종족' })).rejects.toThrow(
      'Invalid job catalog'
    )
    expect(await readFile(filename, 'utf8')).toBe(contents)
  })

  it('rejects built-in race collisions and unknown race references', async () => {
    await expect(addRace(root, { key: 'human', label: '다른 종족' })).rejects.toThrow(
      '이미 사용 중인 key'
    )
    await expect(addRace(root, { key: 'other', label: '인간' })).rejects.toThrow(
      '이미 사용 중인 표시명'
    )
    await expect(promoteJobs(root, { ...request, race: 'not-registered' })).rejects.toThrow(
      'Unknown race key'
    )
  })

  it('writes pretty JSON with numeric ID ordering and no temp file', async () => {
    await setJobsHidden(root, {
      jobIds: ['9100', '12005', '000', '00', '9100'],
      hidden: true
    })
    expect(await readFile(filename, 'utf8')).toBe(`{
  "schemaVersion": 7,
  "acknowledgedJobChanges": [],
  "pendingConfirmations": {},
  "pendingKeyChanges": {},
  "pendingEdits": {},
  "migratedJobRecords": [],
  "pendingAttachments": [],
  "pendingDeactivations": [],
  "hiddenJobIds": [
    "00",
    "000",
    "9100",
    "12005"
  ],
  "promotedClasses": [],
  "customAffiliations": [],
  "customRaces": [],
  "pendingWeaponTypes": []
}
`)
    await setJobsHidden(root, { jobIds: ['12005'], hidden: false })
    expect((await readJobCatalog(root)).hiddenJobIds).toEqual(['00', '000', '9100'])
    expect(await readdir(directory)).toEqual(['catalog.json'])
  })

  it('normalizes unsorted and duplicate IDs when reading a catalog', async () => {
    await mkdir(directory)
    await writeFile(
      filename,
      '{"schemaVersion":1,"hiddenJobIds":["12005","9100","000","9100","00"],"promotedClasses":[]}'
    )

    expect((await readJobCatalog(root)).hiddenJobIds).toEqual(['00', '000', '9100', '12005'])
  })

  it('leaves the file untouched when requested IDs are already in the desired state', async () => {
    const catalog = await setJobsHidden(root, { jobIds: ['9100'], hidden: true })
    await utimes(filename, 1, 1)
    const { mtimeMs } = await stat(filename)

    expect(await setJobsHidden(root, { jobIds: ['9100', '9100'], hidden: true })).toEqual(catalog)
    expect(await setJobsHidden(root, { jobIds: ['12005'], hidden: false })).toEqual(catalog)
    expect((await stat(filename)).mtimeMs).toBe(mtimeMs)
  })

  it('does not create a catalog when unhiding an ID that is already visible', async () => {
    const catalog = await readJobCatalog(root)
    expect(await setJobsHidden(root, { jobIds: ['9100'], hidden: false })).toEqual(catalog)
    expect(await readdir(root)).toEqual([])
  })

  it('serializes hiding, promoting, and demoting with the same atomic storage', async () => {
    const [, promoted] = await Promise.all([
      setJobsHidden(root, { jobIds: ['19000', '19112', '12005'], hidden: true }),
      promoteJobs(root, { ...request, displayName: '  레테  ' }),
      setJobsHidden(root, { jobIds: ['19002'], hidden: true })
    ])
    const [item] = promoted.promotedClasses
    expect(item).toMatchObject(request)
    expect(item.classKey).toMatch(/^app-[0-9a-f-]{36}$/)
    expect(new Date(item.createdAt).toISOString()).toBe(item.createdAt)
    expect(promoted.hiddenJobIds).toEqual(['12005'])
    expect(await readJobCatalog(root)).toEqual({
      ...promoted,
      hiddenJobIds: ['12005', '19002']
    })
    const demoted = await demoteClass(root, item.classKey)
    expect(demoted.promotedClasses).toEqual([])
    expect(demoted.hiddenJobIds).toEqual(['12005', '19002'])
    expect(await readJobCatalog(root)).toEqual(demoted)
    expect(await readdir(directory)).toEqual(['catalog.json'])
    await expect(demoteClass(root, item.classKey)).rejects.toThrow('unknown-class-key')
  })

  it.each([
    ['missing-display-name', { displayName: '  ' }],
    ['missing-stage-4', { stages: [{ jobId: '19000', stage: 0 }] }],
    [
      'duplicate-stage',
      {
        stages: [
          { jobId: '19000', stage: 4 },
          { jobId: '19112', stage: 4 }
        ]
      }
    ],
    [
      'duplicate-stage',
      { stages: [{ jobId: '19000', stage: 0 }, { jobId: '19001', stage: 0 }, request.stages[1]] }
    ],
    ['invalid-stage', { stages: [{ jobId: '19000', stage: 5 }, request.stages[1]] }],
    ['invalid-job-id', { stages: [{ jobId: '123456', stage: 0 }, request.stages[1]] }],
    ['duplicate-job-id', { stages: [{ jobId: '19112', stage: 0 }, request.stages[1]] }],
    ['invalid-request', { affiliation: null }]
  ])('returns %s in the shared validator and rejects writes', async (code, overrides) => {
    const input = { ...request, ...overrides } as PromoteJobsRequest
    expect(validatePromotion(input)).toContain(code)
    await expect(promoteJobs(root, input)).rejects.toThrow(code)
    expect(await readdir(root)).toEqual([])
  })

  it('accepts every supported stage in one promotion', async () => {
    const stages = [0, 1, 1.5, 2, 2.5, 3, 4, 6].map((stage, index) => ({
      jobId: String(19000 + index),
      stage
    }))
    expect((await promoteJobs(root, { ...request, stages })).promotedClasses[0].stages).toEqual(
      stages
    )
  })

  it('rejects a concurrent promotion sharing any jobID and keeps the queue usable', async () => {
    const first = promoteJobs(root, request)
    const second = promoteJobs(root, {
      ...request,
      stages: [request.stages[0], { jobId: '19212', stage: 4 }]
    })
    await expect(second).rejects.toThrow('already-promoted')
    const catalog = await first
    expect(validatePromotion(request, catalog.promotedClasses)).toEqual(['already-promoted'])
    expect(await readJobCatalog(root)).toEqual(catalog)
    await expect(demoteClass(root, catalog.promotedClasses[0].classKey)).resolves.toMatchObject({
      promotedClasses: []
    })
  })

  it.each([
    ['malformed entry', () => [null]],
    ['missing stage 4', (item) => [{ ...item, stages: [request.stages[0]] }]],
    ['invalid class key', (item) => [{ ...item, classKey: 'Invalid_Key' }]],
    ['invalid timestamp', (item) => [{ ...item, createdAt: 'invalid' }]],
    ['reused class key', (item) => [item, { ...item, stages: [{ jobId: '19212', stage: 4 }] }]],
    [
      'cross-class overlap',
      (item) => [item, { ...item, classKey: 'app-00000000-0000-4000-8000-000000000000' }]
    ]
  ] satisfies [string, (item: PromotedClass) => unknown[]][])(
    'rejects %s in the stored promoted classes without overwriting',
    async (_, buildClasses) => {
      const catalog = await promoteJobs(root, request)
      const contents = JSON.stringify({
        ...catalog,
        promotedClasses: buildClasses(catalog.promotedClasses[0])
      })
      await writeFile(filename, contents)
      await expect(readJobCatalog(root)).rejects.toThrow('Invalid job catalog')
      await expect(promoteJobs(root, request)).rejects.toThrow('Invalid job catalog')
      await expect(demoteClass(root, catalog.promotedClasses[0].classKey)).rejects.toThrow(
        'Invalid job catalog'
      )
      expect(await readFile(filename, 'utf8')).toBe(contents)
    }
  )
})

const subWeapon: NewWeaponType = {
  key: '550e8400-e29b-41d4-a716-446655440000',
  category: 'subWeapon',
  part: '새 보조무기',
  englishName: 'New Secondary',
  classGroupKeys: ['warrior'],
  handType: null,
  weaponConstant: null
}

describe('attachment', () => {
  const classKey = 'app-00000000-0000-4000-8000-000000000000'
  const target: PromotedClass = {
    ...request,
    classKey,
    race: '',
    createdAt: '2026-12-10T00:00:00.000Z'
  }
  const other: PromotedClass = {
    ...target,
    classKey: 'other',
    stages: [{ jobId: '124', stage: 4 }]
  }

  it('validates targets, IDs and stages without requiring stage 4', () => {
    const stages = [{ jobId: '19113', stage: 6 }]
    expect(validateAttachment({ classKey, stages }, [target])).toEqual([])
    expect(validateAttachment({ classKey: 'missing', stages }, [target])).toEqual(['unknown-class'])
    expect(validateAttachment({ classKey, stages: [] }, [target])).toEqual(['invalid-request'])
    expect(
      validateAttachment(
        {
          classKey,
          stages: [
            { jobId: '19112', stage: 4 },
            { jobId: '124', stage: 1 },
            { jobId: '124', stage: 1 },
            { jobId: 'bad', stage: 5 }
          ]
        },
        [target, other]
      )
    ).toEqual([
      'already-promoted',
      'duplicate-stage',
      'duplicate-job-id',
      'invalid-stage',
      'invalid-job-id',
      'stage-taken'
    ])
  })

  it('serializes stage conflicts and preserves the class metadata and stage order', async () => {
    const {
      promotedClasses: [promoted]
    } = await promoteJobs(root, request)
    await setJobsHidden(root, { jobIds: ['19113', '19114'], hidden: true })
    const attach = (jobId: string, stage: number) =>
      attachJobs(root, { classKey: promoted.classKey, stages: [{ jobId, stage }] })
    const [first, conflict, second] = await Promise.allSettled([
      attach('19113', 6),
      attach('19114', 6),
      attach('19110', 2)
    ])
    expect(first.status).toBe('fulfilled')
    expect(conflict).toMatchObject({ status: 'rejected', reason: new Error('stage-taken') })
    expect(second.status).toBe('fulfilled')
    expect(await readJobCatalog(root)).toMatchObject({
      hiddenJobIds: ['19114'],
      promotedClasses: [
        {
          ...promoted,
          stages: [
            promoted.stages[0],
            { jobId: '19110', stage: 2 },
            promoted.stages[1],
            { jobId: '19113', stage: 6 }
          ]
        }
      ]
    })
    expect(await readdir(directory)).toEqual(['catalog.json'])
  })
})

describe('pending weapons', () => {
  it('reads v2 as v5 and persists registration on the next write', async () => {
    await mkdir(directory)
    const contents = JSON.stringify({
      schemaVersion: 2,
      hiddenJobIds: [],
      promotedClasses: [],
      customAffiliations: [],
      customRaces: [{ key: 'demon-race', label: '마족', createdAt: '2026-12-10T00:00:00.000Z' }]
    })
    await writeFile(filename, contents)
    const legacy = await readJobCatalog(root)
    expect(legacy).toMatchObject({
      schemaVersion: 7,
      acknowledgedJobChanges: [],
      pendingConfirmations: {},
      pendingKeyChanges: {},
      pendingEdits: {},
      migratedJobRecords: [],
      pendingAttachments: [],
      pendingDeactivations: [],
      pendingWeaponTypes: []
    })
    expect(await readFile(filename, 'utf8')).toBe(contents)
    const updated = await addPendingWeaponType(root, subWeapon, [])
    expect(await readJobCatalog(root)).toEqual(updated)
    expect(updated).toMatchObject({
      customRaces: legacy.customRaces,
      pendingWeaponTypes: [{ ...subWeapon, createdAt: expect.any(String) }]
    })
  })

  it('rejects key collisions across categories and concurrent local registrations', async () => {
    await expect(
      addPendingWeaponType(root, subWeapon, [
        {
          ...subWeapon,
          category: 'weapon',
          key: subWeapon.key.toUpperCase()
        }
      ])
    ).rejects.toThrow('이미 사용 중인 무기 키')
    const [first, conflict] = await Promise.allSettled([
      addPendingWeaponType(root, subWeapon, []),
      addPendingWeaponType(root, { ...subWeapon, part: '다른 무기' }, [])
    ])
    expect(first.status).toBe('fulfilled')
    expect(conflict).toMatchObject({
      status: 'rejected',
      reason: new Error('이미 사용 중인 무기 키입니다.')
    })
    expect((await readJobCatalog(root)).pendingWeaponTypes).toHaveLength(1)
  })

  it.each([{ handType: 'oneHanded' }, { classGroupKeys: [] }, { createdAt: 'bad' }])(
    'rejects a corrupt persisted pending weapon %j',
    async (patch) => {
      const catalog = await addPendingWeaponType(root, subWeapon, [])
      const contents = JSON.stringify({
        ...catalog,
        pendingWeaponTypes: [{ ...catalog.pendingWeaponTypes[0], ...patch }]
      })
      await writeFile(filename, contents)
      await expect(readJobCatalog(root)).rejects.toThrow(
        'Invalid job catalog: invalid pending weapon type'
      )
      expect(await readFile(filename, 'utf8')).toBe(contents)
    }
  )
})

it('migrates v6 without losing confirmations and persists acknowledgements once', async () => {
  const { acknowledgedJobChanges: _old, ...empty } = await readJobCatalog(root)
  await mkdir(directory)
  await writeFile(
    filename,
    JSON.stringify({ ...empty, schemaVersion: 6, pendingConfirmations: { hero: true } })
  )
  expect(await readJobCatalog(root)).toMatchObject({
    schemaVersion: 7,
    acknowledgedJobChanges: [],
    pendingConfirmations: { hero: true }
  })
  await acknowledgeJobChange(root, '1.2.421', '112')
  await acknowledgeJobChange(root, '1.2.421', '112')
  expect((await readJobCatalog(root)).acknowledgedJobChanges).toEqual(['1.2.421:112'])
})
