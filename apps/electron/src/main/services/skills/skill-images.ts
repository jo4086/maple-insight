import { readFile } from 'node:fs/promises'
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

export async function listSkillImageData(
  version: string,
  identities: SkillImageIdentity[],
  root = resolveSkillImageRoot()
): Promise<SkillImageData[]> {
  const versionRoot = join(root, version)
  return Promise.all(
    identities.map(async (identity) => {
      const [icon, iconMouseOver, iconDisabled] = await Promise.all(
        iconNames.map((name) => readIcon(versionRoot, identity, name))
      )
      return { ...identity, icon, iconMouseOver, iconDisabled }
    })
  )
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
