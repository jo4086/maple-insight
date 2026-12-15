import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, it, vi } from 'vitest'

import { jobClassRepository } from '../jobs/job-db-repository'

import { createContextReader } from './compare-context'
import { createPreviewReader, listPreviewFiles } from './raw-data-preview'

const version = '1.2.419'
const request = { version, filename: 'ms_job.json', page: 1, pageSize: 10, query: '' }

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'preview-'))
  const dir = join(root, 'production', version, 'json')
  await mkdir(dir, { recursive: true })
  await writeFile(
    join(dir, request.filename),
    JSON.stringify(
      Array.from({ length: 21 }, (_, id) => ({
        jobID: String(id),
        jobName: 'Mage' + id,
        value: 'Ice'
      }))
    )
  )
  return { root, dir }
}

it('lists only JSON files and rejects paths outside the version', async () => {
  const { root, dir } = await fixture()
  await mkdir(join(dir, 'folder.json'))
  await writeFile(join(dir, 'notes.txt'), '')
  await writeFile(join(dir, 'ms_skillLevel.json'), '[]')
  expect(await listPreviewFiles(root, { version })).toEqual(['ms_job.json', 'ms_skillLevel.json'])
  for (const filename of [
    '../x.json',
    '..\\x.json',
    '/x.json',
    'nested/x.json',
    'notes.txt',
    'folder.json'
  ]) {
    await expect(createPreviewReader()(root, { ...request, filename })).rejects.toThrow()
  }
  await expect(listPreviewFiles(root, { version: '..' })).rejects.toThrow()
})

it('searches all rows before paging and refreshes a changed file', async () => {
  const { root, dir } = await fixture()
  const read = createPreviewReader()
  expect(await read(root, { ...request, page: 3, query: 'ICE' })).toMatchObject({
    total: 21,
    page: 3,
    items: [{ jobID: '20' }]
  })
  expect(await read(root, { ...request, query: 'mAGE1', page: 2 })).toMatchObject({
    total: 11,
    page: 2,
    items: [{ jobID: '19' }]
  })
  expect(await read(root, { ...request, query: '"jobID":"2"' })).toMatchObject({ total: 1 })
  await writeFile(join(dir, request.filename), '[]')
  expect(await read(root, request)).toEqual({ total: 0, page: 1, items: [] })
})

it('resolves preview references without a saved comparison', async () => {
  const { root } = await fixture()
  const mock = vi.spyOn(jobClassRepository, 'read').mockRejectedValue(new Error('offline'))
  try {
    const detail = { field: 'jobID' as const, id: '2', deleted: false }
    const result = await createContextReader()(root, {
      baseVersion: version,
      compareVersion: version,
      references: [detail],
      detail
    })
    expect(result.labels).toEqual(['Mage2'])
    expect(result.detail).toMatchObject({ counts: [] })
  } finally {
    mock.mockRestore()
  }
})
