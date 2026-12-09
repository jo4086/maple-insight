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

import { readJobCatalog, setJobsHidden } from './job-catalog'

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

  it('preserves promoted class values when concurrent updates are serialized', async () => {
    const promotedClasses = [
      { classKey: 'app-fixture', stages: [{ jobId: '19000', stage: 0 }], extra: true }
    ]
    await mkdir(directory)
    await writeFile(
      filename,
      JSON.stringify({ schemaVersion: 1, hiddenJobIds: [], promotedClasses })
    )
    await Promise.all([
      setJobsHidden(root, { jobIds: ['19001'], hidden: true }),
      setJobsHidden(root, { jobIds: ['19002'], hidden: true })
    ])
    expect(await readJobCatalog(root)).toEqual({
      schemaVersion: 1,
      hiddenJobIds: ['19001', '19002'],
      promotedClasses
    })
  })
})
