import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, expect, it, vi } from 'vitest'

import { applyExtractorLine, listSkillImageData } from './skill-images'

vi.mock('@electron-toolkit/utils', () => ({ is: { dev: true } }))
vi.mock('electron', () => ({ app: { getAppPath: () => '' } }))

const temporaryRoots: string[] = []

afterEach(async () => {
  await Promise.all(
    temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  )
})

it('reads icons only from the requested data version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'maple-skill-images-'))
  temporaryRoots.push(root)
  const imageDirectory = join(root, '1.2.419', '112', '1121000')
  await mkdir(imageDirectory, { recursive: true })
  await writeFile(
    join(imageDirectory, 'icon.png'),
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(16)])
  )
  const identities = [{ jobId: '112', skillId: '1121000' }]

  const current = await listSkillImageData('1.2.419', identities, root)
  const other = await listSkillImageData('1.2.420', identities, root)

  expect(current[0].icon).toMatch(/^data:image\/png;base64,/)
  expect(other[0].icon).toBeNull()
})

it('tracks full extraction progress from extractor output lines', () => {
  let progress = {
    phase: 'loading' as const,
    processedJobs: 0,
    totalJobs: 0,
    currentJobId: null,
    created: 0,
    reused: 0,
    missing: 0,
    failed: 0
  } as Parameters<typeof applyExtractorLine>[0]

  for (const line of [
    'PACKS loaded=11 dir=D:\\Game\\Maple\\Data\\Packs',
    'TOTAL jobs=3',
    'JOB jobID=000 skills=84 created=252 reused=0 missing=0 failed=0',
    'MISSING 100/1001005/iconDisabled',
    'JOB jobID=100 skills=7 created=20 reused=0 missing=1 failed=0',
    'MISSING_JOB jobID=110: no skill IMG'
  ]) {
    progress = applyExtractorLine(progress, line) ?? progress
  }

  expect(progress).toEqual({
    phase: 'extracting',
    processedJobs: 3,
    totalJobs: 3,
    currentJobId: '110',
    created: 272,
    reused: 0,
    missing: 1,
    failed: 0
  })
})

it('borrows an unchanged skill icon from the nearest other version', async () => {
  const root = await mkdtemp(join(tmpdir(), 'maple-skill-images-'))
  temporaryRoots.push(root)
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(16)])
  for (const [version, skillId] of [
    ['1.2.419', '1121000'],
    ['1.2.421', '1121001'],
    ['1.2.421', '1121002'],
    ['1.2.422', '1121003'],
    ['1.2.424', '1121004']
  ]) {
    await mkdir(join(root, version, '112', skillId), { recursive: true })
    await writeFile(join(root, version, '112', skillId, 'icon.png'), png)
  }
  const asked: string[] = []
  const unchanged = async (from: string, ids: string[]) => {
    asked.push(from + ':' + ids.join(','))
    return new Set(ids.filter((id) => id !== '1121002'))
  }
  const ids = ['1121000', '1121001', '1121002', '1121003', '1121004'].map((skillId) => ({
    jobId: '112',
    skillId
  }))
  const rows = await listSkillImageData('1.2.422', ids, root, unchanged)

  expect(rows.map((row) => [row.skillId, Boolean(row.icon), row.sourceVersion])).toEqual([
    ['1121000', true, '1.2.419'],
    ['1121001', true, '1.2.421'],
    ['1121002', false, undefined],
    ['1121003', true, undefined],
    ['1121004', true, '1.2.424']
  ])
  // 이전 버전 가까운 순 → 이후 버전 순으로 묻고, 원본이 다른 스킬은 더 찾지 않는다.
  expect(asked).toEqual(['1.2.421:1121001,1121002', '1.2.419:1121000', '1.2.424:1121004'])
})
