import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

import { is } from '@electron-toolkit/utils'
import { app } from 'electron'

import type {
  ExtractSkillImagesResult,
  SkillImageData,
  SkillImageExtractionProgress,
  SkillImageIdentity
} from '../../../shared/skill-images'

import { ensureExtractorBuilt } from './extractor-build'
import {
  dotnetCommand,
  pathForWindows,
  repositoryRoot,
  resolveExtractorPaths,
  runProcess,
  withExtractorLock
} from './extractor-runtime'

export { resolveWzPath } from './extractor-runtime'

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const iconNames = ['icon', 'iconMouseOver', 'iconDisabled'] as const
const summaryPattern =
  /SUMMARY jobs=(\d+) created=(\d+) reused=(\d+) missing=(\d+) failed=(\d+) missingJobs=(\d+)/
const totalPattern = /^TOTAL jobs=(\d+)/
const jobPattern =
  /^JOB jobID=(\d+) skills=\d+ created=(\d+) reused=(\d+) missing=(\d+) failed=(\d+)/
const missingJobPattern = /^MISSING_JOB jobID=(\d+)/

export function resolveSkillImageRoot(): string {
  if (process.env.MAPLE_SKILL_IMAGE_ROOT) return resolve(process.env.MAPLE_SKILL_IMAGE_ROOT)
  if (is.dev) return join(repositoryRoot(), 'tools/maple-skill-extractor/output/skills')
  return join(app.getPath('userData'), 'skill-images', 'skills')
}

export function normalizeSkillJobId(jobId: string): string {
  return jobId.replace(/^0+/, '').padStart(3, '0')
}

async function readIcon(
  root: string,
  identity: SkillImageIdentity,
  name: (typeof iconNames)[number]
): Promise<string | null> {
  const filePath = join(root, normalizeSkillJobId(identity.jobId), identity.skillId, `${name}.png`)
  let bytes: Buffer
  try {
    bytes = await readFile(filePath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  if (bytes.length < 24 || bytes.length > 1024 * 1024 || !bytes.subarray(0, 8).equals(pngSignature))
    return null
  return `data:image/png;base64,${bytes.toString('base64')}`
}

/** 다른 이미지 버전 폴더: 이전 버전을 가까운 순으로, 그다음 이후 버전을 가까운 순으로 */
async function otherImageVersions(root: string, version: string): Promise<string[]> {
  const order = (v: string) => v.split('.').map(Number)
  const compare = (a: string, b: string) => {
    const [x, y] = [order(a), order(b)]
    for (let i = 0; i < Math.max(x.length, y.length); i += 1)
      if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
    return 0
  }
  let names: string[]
  try {
    names = await readdir(root)
  } catch {
    return []
  }
  const versions = names.filter((name) => /^\d+(\.\d+)+$/.test(name))
  return [
    ...versions.filter((v) => compare(v, version) < 0).sort((a, b) => compare(b, a)),
    ...versions.filter((v) => compare(v, version) > 0).sort(compare)
  ]
}

/**
 * 이 버전에 이미지가 없는 스킬은 그 스킬 이미지가 있는 다른 버전을 찾는다(이전 버전 가까운 순 → 이후 버전 가까운 순).
 * unchanged가 원본이 같다고 하면 그 이미지를 쓰고(sourceVersion에 그 버전), 다르면 그 스킬은 더 찾지 않는다.
 */
export async function listSkillImageData(
  version: string,
  identities: SkillImageIdentity[],
  root = resolveSkillImageRoot(),
  unchanged?: (from: string, skillIds: string[]) => Promise<Set<string>>
): Promise<SkillImageData[]> {
  const read = async (at: string, identity: SkillImageIdentity) => {
    const [icon, iconMouseOver, iconDisabled] = await Promise.all(
      iconNames.map((name) => readIcon(join(root, at), identity, name))
    )
    return { ...identity, icon, iconMouseOver, iconDisabled }
  }
  const result: SkillImageData[] = await Promise.all(identities.map((id) => read(version, id)))
  let missing = result.filter((row) => !row.icon)
  if (!unchanged || !missing.length) return result
  for (const from of await otherImageVersions(root, version)) {
    if (!missing.length) break
    const found = await Promise.all(missing.map((identity) => read(from, identity)))
    const here = found.filter((row) => row.icon)
    if (!here.length) continue
    const same = await unchanged(
      from,
      here.map((row) => row.skillId)
    )
    for (const row of here) {
      if (!same.has(row.skillId)) continue
      const index = result.findIndex((r) => r.jobId === row.jobId && r.skillId === row.skillId)
      result[index] = { ...row, sourceVersion: from }
    }
    const done = new Set(here.map((row) => row.jobId + ':' + row.skillId))
    missing = missing.filter((row) => !done.has(row.jobId + ':' + row.skillId))
  }
  return result
}

type ProgressCounts = Omit<SkillImageExtractionProgress, 'version'>

/** 추출기 출력 한 줄을 읽어 진행 상황을 갱신한다. 진행에 영향이 없는 줄이면 null을 돌려준다. */
export function applyExtractorLine(current: ProgressCounts, line: string): ProgressCounts | null {
  const total = line.match(totalPattern)
  if (total) return { ...current, phase: 'extracting', totalJobs: Number(total[1]) }
  const job = line.match(jobPattern)
  if (job) {
    const [, jobId, created, reused, missing, failed] = job
    return {
      ...current,
      phase: 'extracting',
      processedJobs: current.processedJobs + 1,
      currentJobId: jobId,
      created: current.created + Number(created),
      reused: current.reused + Number(reused),
      missing: current.missing + Number(missing),
      failed: current.failed + Number(failed)
    }
  }
  const missingJob = line.match(missingJobPattern)
  if (missingJob)
    return {
      ...current,
      phase: 'extracting',
      processedJobs: current.processedJobs + 1,
      currentJobId: missingJob[1]
    }
  return null
}

type ExtractorSelection = { kind: 'jobs'; jobIds: string[] } | { kind: 'all' }

async function runExtractor(
  version: string,
  selection: ExtractorSelection,
  onProgress?: (progress: SkillImageExtractionProgress) => void
): Promise<ExtractSkillImagesResult> {
  await ensureExtractorBuilt()
  const { wzPath: windowsWzPath, extractorPath: windowsExtractorPath } =
    await resolveExtractorPaths()
  const windowsOutputRoot = await pathForWindows(join(resolveSkillImageRoot(), version))
  const selectorArgs =
    selection.kind === 'all'
      ? ['--all']
      : [
          '--job-ids',
          [...new Set(selection.jobIds.map(normalizeSkillJobId))]
            .sort((left, right) => Number(left) - Number(right))
            .join(',')
        ]
  const command = dotnetCommand()

  let progress: ProgressCounts = {
    phase: 'loading',
    processedJobs: 0,
    totalJobs: selection.kind === 'jobs' ? selection.jobIds.length : 0,
    currentJobId: null,
    created: 0,
    reused: 0,
    missing: 0,
    failed: 0
  }
  onProgress?.({ version, ...progress })
  const output = await runProcess(
    command,
    [windowsExtractorPath, '--wz', windowsWzPath, '--output', windowsOutputRoot, ...selectorArgs],
    onProgress
      ? (line): void => {
          const next = applyExtractorLine(progress, line)
          if (!next) return
          progress = next
          onProgress({ version, ...progress })
        }
      : undefined
  )
  const match = output.match(summaryPattern)
  if (!match) throw new Error('스킬 이미지 추출기 결과 요약을 읽을 수 없습니다.')
  const [, jobs, created, reused, missing, failed, missingJobs] = match.map(Number)
  return { jobs, created, reused, missing, failed, missingJobs }
}

export async function extractSkillImages(
  version: string,
  jobIds: string[]
): Promise<ExtractSkillImagesResult> {
  return withExtractorLock('스킬 이미지 추출', () =>
    runExtractor(version, { kind: 'jobs', jobIds })
  )
}

/** WZ에 있는 모든 스킬 IMG(0차 공용, 아이템·이벤트 스킬 포함)의 아이콘을 추출한다. */
export async function extractAllSkillImages(
  version: string,
  onProgress: (progress: SkillImageExtractionProgress) => void
): Promise<ExtractSkillImagesResult> {
  return withExtractorLock('스킬 이미지 추출', () =>
    runExtractor(version, { kind: 'all' }, onProgress)
  )
}
