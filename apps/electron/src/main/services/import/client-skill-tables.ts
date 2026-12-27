import { randomUUID } from 'node:crypto'
import { access, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { app } from 'electron'

import type { ClientSkillTableExportProgress } from '../../../shared/data-import'
import { ensureExtractorBuilt } from '../skills/extractor-build'
import {
  dotnetCommand,
  pathForWindows,
  resolveExtractorPaths,
  runProcess,
  withExtractorLock
} from '../skills/extractor-runtime'

/** 위컴알 "스킬 내보내기"와 같은 6개 CSV. 업로드 화면의 버전 폴더 형식과 같다. */
export const CLIENT_SKILL_TABLE_FILES = [
  'ms_job',
  'ms_skill',
  'ms_skillLevel',
  'ms_skillCommon',
  'ms_skillPVPCommon',
  'ms_skillH'
] as const

type ProgressState = Omit<ClientSkillTableExportProgress, 'version'>

const totalPattern = /^TABLES_TOTAL jobs=(\d+)/
const jobPattern = /^TABLES_JOB index=(\d+) jobID=(\d+)/
const tablePattern = /^TABLE name=/
const summaryPattern = /TABLES_SUMMARY jobs=(\d+) skills=(\d+) levels=(\d+)/

/** 추출기 출력 한 줄을 읽어 진행 상황을 갱신한다. 진행에 영향이 없는 줄이면 null을 돌려준다. */
export function applyTableExportLine(current: ProgressState, line: string): ProgressState | null {
  const total = line.match(totalPattern)
  if (total) return { ...current, phase: 'exporting', totalJobs: Number(total[1]) }
  const job = line.match(jobPattern)
  if (job)
    return { ...current, phase: 'exporting', processedJobs: Number(job[1]), currentJobId: job[2] }
  if (tablePattern.test(line) && current.phase !== 'writing')
    return { ...current, phase: 'writing', currentJobId: null }
  return null
}

/** 내보낸 CSV를 두는 앱 전용 임시 폴더. 새 추출을 시작하면 이전 결과를 지운다. */
function exportRoot(): string {
  return join(app.getPath('temp'), 'maple-insight-client-export')
}

export type ClientSkillTableExportResult = {
  /** `<임시 폴더>/<세션>/<버전>`. 폴더 이름이 버전이라 업로드 화면이 버전을 그대로 읽는다. */
  directory: string
  jobs: number
  skills: number
  levels: number
}

/** wzPath를 주면 그 클라이언트(백업 · 테섭 등)에서, 없으면 설치된 본섭에서 추출한다. */
export async function exportClientSkillTables(
  version: string,
  onProgress?: (progress: ClientSkillTableExportProgress) => void,
  wzPath?: string
): Promise<ClientSkillTableExportResult> {
  return withExtractorLock('클라이언트 데이터 추출', () =>
    runTableExport(version, onProgress, wzPath)
  )
}

async function runTableExport(
  version: string,
  onProgress?: (progress: ClientSkillTableExportProgress) => void,
  wzOverride?: string
): Promise<ClientSkillTableExportResult> {
  await ensureExtractorBuilt()
  const { wzPath, extractorPath } = await resolveExtractorPaths(wzOverride)
  const root = exportRoot()
  await rm(root, { recursive: true, force: true })
  const directory = join(root, randomUUID(), version)
  await mkdir(directory, { recursive: true })

  let progress: ProgressState = {
    phase: 'loading',
    processedJobs: 0,
    totalJobs: 0,
    currentJobId: null
  }
  onProgress?.({ version, ...progress })
  const output = await runProcess(
    dotnetCommand(),
    [
      extractorPath,
      'export-skill-tables',
      '--wz',
      wzPath,
      '--output',
      await pathForWindows(directory)
    ],
    (line) => {
      const next = applyTableExportLine(progress, line)
      if (!next) return
      progress = next
      onProgress?.({ version, ...progress })
    },
    '클라이언트 직업·스킬 데이터 추출'
  )

  const summary = output.match(summaryPattern)
  if (!summary) throw new Error('클라이언트 데이터 추출기 결과 요약을 읽을 수 없습니다.')
  await Promise.all(CLIENT_SKILL_TABLE_FILES.map((name) => access(join(directory, `${name}.csv`))))
  const [, jobs, skills, levels] = summary.map(Number)
  return { directory, jobs, skills, levels }
}
