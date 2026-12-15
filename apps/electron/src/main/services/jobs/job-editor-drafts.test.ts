import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  symlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { JobDraft } from '../../../shared/job-data'

import {
  clearJobEditorDraft,
  listJobEditorDrafts,
  readJobEditorDraft,
  writeJobEditorDraft
} from './job-editor-drafts'

vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>()
  return { ...fs, rename: vi.fn(fs.rename) }
})

const baseline: JobDraft = {
  jobId: '112',
  jobName: '히어로',
  displayName: '히어로',
  classKey: 'hero',
  englishName: 'Hero',
  affiliation: '모험가',
  classGroup: ['전사'],
  mainStat: 'STR',
  subStat: 'DEX',
  primaryWeapons: [],
  secondaryWeapons: [],
  newWeaponTypes: [],
  revision: 3
}
const input = {
  jobId: '112',
  classKey: 'hero',
  version: '1.2.3',
  draft: { ...baseline, classKey: 'Invalid key', displayName: '', englishName: '', mainStat: '' },
  baseline
}

async function createTempDirectory(): Promise<string> {
  return mkdtemp(join(await realpath(tmpdir()), 'maple-job-editor-test-'))
}

describe('job editor draft storage', () => {
  let root: string
  let directory: string
  beforeEach(async () => {
    root = await createTempDirectory()
    directory = join(root, '.job-editor-drafts')
  })

  it('stores incomplete input and its baseline separately from the catalog', async () => {
    expect(await listJobEditorDrafts(root)).toEqual([])
    expect(await readJobEditorDraft(root, 'hero')).toBeNull()
    await clearJobEditorDraft(root, 'hero')

    await writeJobEditorDraft(root, input)
    expect(await readdir(root)).toEqual(['.job-editor-drafts'])
    const stored = await readJobEditorDraft(root, 'hero')
    expect(stored).toEqual({ ...input, savedAt: expect.any(String) })
    expect(await listJobEditorDrafts(root)).toEqual([
      { classKey: 'hero', jobId: '112', version: '1.2.3', savedAt: stored?.savedAt }
    ])
    await clearJobEditorDraft(root, 'hero')
    expect(await readJobEditorDraft(root, 'hero')).toBeNull()
    expect(await listJobEditorDrafts(root)).toEqual([])
  })

  it('rejects unsafe keys, mismatched identities and malformed input', async () => {
    for (const classKey of ['../hero', 'Hero', '__proto__']) {
      await expect(writeJobEditorDraft(root, { ...input, classKey })).rejects.toThrow()
      await expect(readJobEditorDraft(root, classKey)).rejects.toThrow()
      await expect(clearJobEditorDraft(root, classKey)).rejects.toThrow()
    }
    await expect(writeJobEditorDraft(root, { ...input, version: '../other' })).rejects.toThrow()
    await expect(
      writeJobEditorDraft(root, { ...input, draft: { ...input.draft, jobId: '122' } })
    ).rejects.toThrow()
    await expect(
      writeJobEditorDraft(root, { ...input, baseline: { ...baseline, revision: -1 } })
    ).rejects.toThrow()
    expect(await readdir(root)).toEqual([])
  })

  it('lists the other drafts when one stored file is unreadable', async () => {
    await writeJobEditorDraft(root, input)
    await writeFile(join(directory, 'paladin.json'), '{ broken')
    expect(await listJobEditorDrafts(root)).toEqual([
      expect.objectContaining({ classKey: 'hero', jobId: '112' })
    ])
  })

  it('rejects symlinked directories and files', async () => {
    const target = await createTempDirectory()
    await symlink(target, directory, 'dir')
    await expect(writeJobEditorDraft(root, input)).rejects.toThrow(/Unsafe/)
    await expect(listJobEditorDrafts(root)).rejects.toThrow(/Unsafe/)

    const otherRoot = await createTempDirectory()
    const otherDirectory = join(otherRoot, '.job-editor-drafts')
    await mkdir(otherDirectory)
    await symlink(join(target, 'missing.json'), join(otherDirectory, 'hero.json'))
    await expect(writeJobEditorDraft(otherRoot, input)).rejects.toThrow(/Unsafe/)
    await expect(readJobEditorDraft(otherRoot, 'hero')).rejects.toThrow(/Unsafe/)
    await expect(clearJobEditorDraft(otherRoot, 'hero')).rejects.toThrow(/Unsafe/)
    expect(await readdir(target)).toEqual([])
  })

  it('publishes by rename and preserves the previous file if replacement fails', async () => {
    const path = join(directory, 'hero.json')
    await writeJobEditorDraft(root, input)
    const previous = await readFile(path, 'utf8')
    vi.mocked(rename).mockImplementationOnce(async (temp, destination) => {
      expect(temp).toMatch(/\.tmp$/)
      expect(destination).toBe(path)
      expect(await readFile(path, 'utf8')).toBe(previous)
      expect(JSON.parse(await readFile(temp, 'utf8')).draft.englishName).toBe('Updated')
      throw new Error('rename failed')
    })

    await expect(
      writeJobEditorDraft(root, { ...input, draft: { ...input.draft, englishName: 'Updated' } })
    ).rejects.toThrow('rename failed')
    expect(await readFile(path, 'utf8')).toBe(previous)
    expect(await readdir(directory)).toEqual(['hero.json'])
  })

  it('orders a discard after an already queued write', async () => {
    const write = writeJobEditorDraft(root, input)
    const clear = clearJobEditorDraft(root, input.classKey)
    await Promise.all([write, clear])
    expect(await readJobEditorDraft(root, input.classKey)).toBeNull()
  })
})
