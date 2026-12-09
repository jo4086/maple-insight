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
  validatePromotion,
  type PromotedClass,
  type PromoteJobsRequest
} from '../../../shared/job-catalog'

import { demoteClass, promoteJobs, readJobCatalog, setJobsHidden } from './job-catalog'

const request: PromoteJobsRequest = {
  displayName: '레테',
  affiliation: '노바',
  classGroup: '전사',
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
      schemaVersion: 1,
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

  it('writes pretty JSON with numeric ID ordering and no temp file', async () => {
    await setJobsHidden(root, {
      jobIds: ['9100', '12005', '000', '00', '9100'],
      hidden: true
    })
    expect(await readFile(filename, 'utf8')).toBe(`{
  "schemaVersion": 1,
  "hiddenJobIds": [
    "00",
    "000",
    "9100",
    "12005"
  ],
  "promotedClasses": []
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
    ['invalid class key', (item) => [{ ...item, classKey: 'hero' }]],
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
