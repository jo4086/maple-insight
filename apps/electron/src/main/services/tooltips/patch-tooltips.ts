import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, join, win32 } from 'node:path'

import { is } from '@electron-toolkit/utils'

import type {
  TooltipImage,
  TooltipResultSummary,
  TooltipRunProgress
} from '../../../shared/patch-tooltips'
import type { StatRequest } from '../../../shared/skill-stats'
import { detectInstalledClientVersion } from '../skills/client-version'
import { baseWzPath } from '../skills/describe-client'
import {
  resolveWzPath,
  dotnetCommand,
  isWindowsPath,
  pathForLocal,
  pathForWindows,
  repositoryRoot,
  runProcess,
  withExtractorLock
} from '../skills/extractor-runtime'
import { resolveWcr2InstallDir } from '../wcr2/wcr2-update'

import { isValidResultName, parseProgressLine, parseTooltipImage } from './tooltip-files'

export { describeClient } from '../skills/describe-client'

const tooltipDir = '스킬 툴팁'
function toolProjectDir(): string {
  return join(repositoryRoot(), 'tools', 'maple-tooltip-compare')
}

export function resolveTooltipToolPath(): string {
  if (process.env.MAPLE_TOOLTIP_COMPARE_DLL) return process.env.MAPLE_TOOLTIP_COMPARE_DLL
  if (is.dev) return join(toolProjectDir(), 'bin/Debug/net8.0-windows/maple-tooltip-compare.dll')
  return join(process.resourcesPath, 'tooltip-compare', 'maple-tooltip-compare.dll')
}

/** 결과를 쌓는 폴더. 환경설정 화면이 생기기 전까지는 환경 변수와 개발 기본값을 쓴다. */
export function resolveTooltipOutputRoot(): string {
  return process.env.MAPLE_TOOLTIP_OUTPUT_DIR || 'D:\\Game\\wzCompare'
}

async function newestSourceTime(): Promise<number> {
  const dir = toolProjectDir()
  const files = (await readdir(dir)).filter((n) => n.endsWith('.cs') || n.endsWith('.csproj'))
  const times = await Promise.all(files.map(async (n) => (await stat(join(dir, n))).mtimeMs))
  return Math.max(...times)
}

/** 개발 실행에서 도구가 없거나 소스보다 오래됐으면 빌드한다. 위컴알 DLL은 설치 폴더를 참조한다. */
async function ensureToolBuilt(onProgress: (p: TooltipRunProgress) => void): Promise<void> {
  if (!is.dev || process.env.MAPLE_TOOLTIP_COMPARE_DLL) return
  const built = await stat(resolveTooltipToolPath()).catch(() => null)
  if (built && built.mtimeMs >= (await newestSourceTime())) return
  onProgress({ phase: 'build' })
  const project = await pathForWindows(join(toolProjectDir(), 'maple-tooltip-compare.csproj'))
  await runProcess(
    dotnetCommand(),
    [
      'build',
      project,
      '-c',
      'Debug',
      '-v',
      'q',
      '-nologo',
      `-p:WcrInstallDir=${resolveWcr2InstallDir()}`
    ],
    undefined,
    '툴팁 비교 도구 빌드'
  )
}

export async function runTooltipCompare(
  request: { oldFolder: string; newFolder: string; name: string },
  onProgress: (p: TooltipRunProgress) => void
): Promise<TooltipResultSummary> {
  if (!isValidResultName(request.name)) throw new Error('결과 이름에 쓸 수 없는 글자가 있습니다.')
  const root = resolveTooltipOutputRoot()
  const output = win32.join(await pathForWindows(root), request.name)
  const localOutput = await pathForLocal(output)
  const existing = await readdir(localOutput).catch(() => null)
  if (existing && existing.length > 0)
    throw new Error(`같은 이름의 결과가 이미 있습니다: ${request.name}. 다른 이름을 쓰세요.`)
  const [oldWz, newWz] = await Promise.all(
    [request.oldFolder, request.newFolder].map(async (f) => baseWzPath(await pathForWindows(f)))
  )
  for (const wz of [oldWz, newWz]) await stat(await pathForLocal(wz))
  // 위컴알 업데이트가 설치 폴더를 바꾸는 동안 돌지 않도록 추출기와 같은 잠금을 쓴다.
  return withExtractorLock('패치 툴팁 만들기', async () => {
    await ensureToolBuilt(onProgress)
    await mkdir(localOutput, { recursive: true })
    onProgress({ phase: 'load' })
    const tool = resolveTooltipToolPath()
    if (!isWindowsPath(tool)) await stat(tool)
    await runProcess(
      dotnetCommand(),
      [
        await pathForWindows(tool),
        '--old',
        oldWz,
        '--new',
        newWz,
        '--output',
        output,
        '--wcr',
        resolveWcr2InstallDir()
      ],
      (line) => {
        const progress = parseProgressLine(line)
        if (progress) onProgress(progress)
      },
      '패치 툴팁 만들기'
    )
    const summary = await readSummary(localOutput, request.name)
    if (!summary) throw new Error('도구가 끝났지만 compare.json이 없습니다.')
    return summary
  })
}

async function readSummary(localDir: string, name: string): Promise<TooltipResultSummary | null> {
  try {
    const data = JSON.parse(await readFile(join(localDir, 'compare.json'), 'utf8')) as Record<
      string,
      unknown
    >
    const count = (v: unknown) => (typeof v === 'number' ? v : 0)
    return {
      name,
      changed: count(data.changed),
      added: count(data.added),
      removed: count(data.removed),
      createdAt: typeof data.createdAt === 'string' ? data.createdAt : null,
      seconds: typeof data.seconds === 'number' ? data.seconds : null
    }
  } catch {
    return null
  }
}

/** 저장 위치 아래에서 compare.json이 있는 결과 폴더(최근 것 먼저) */
export async function listTooltipResults(): Promise<TooltipResultSummary[]> {
  const root = await pathForLocal(resolveTooltipOutputRoot())
  const names = await readdir(root, { withFileTypes: true }).catch(() => [])
  const summaries = await Promise.all(
    names.filter((e) => e.isDirectory()).map((e) => readSummary(join(root, e.name), e.name))
  )
  return summaries
    .filter((s): s is TooltipResultSummary => s !== null)
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
}

async function resultDir(name: string): Promise<string> {
  if (!isValidResultName(name)) throw new Error('잘못된 결과 이름입니다.')
  return join(await pathForLocal(resolveTooltipOutputRoot()), name, tooltipDir)
}

export async function listTooltipImages(name: string): Promise<TooltipImage[]> {
  const files = await readdir(await resultDir(name)).catch(() => [] as string[])
  return files
    .map(parseTooltipImage)
    .filter((i): i is TooltipImage => i !== null)
    .sort((a, b) => Number(a.skillId) - Number(b.skillId))
}

export async function readTooltipImage(name: string, file: string): Promise<string> {
  if (!parseTooltipImage(file) || basename(file) !== file)
    throw new Error('잘못된 이미지 이름입니다.')
  const bytes = await readFile(join(await resultDir(name), file))
  return `data:image/png;base64,${bytes.toString('base64')}`
}

async function skillFolder(server: string, version: string) {
  return join(await pathForLocal(resolveTooltipOutputRoot()), 'skills', server + '-' + version)
}

export async function readSkillTooltip(server: string, version: string, id: string) {
  try {
    const bytes = await readFile(join(await skillFolder(server, version), id + '.png'))
    return 'data:image/png;base64,' + bytes.toString('base64')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

export async function renderSkillTooltips(
  server: string,
  { version, skillIds }: StatRequest,
  progress: (message: string) => void
) {
  const wz = await resolveWzPath()
  const client = await detectInstalledClientVersion(wz)
  if (client.status === 'unknown') throw new Error(client.reason)
  const installed = client.server === 'test' ? 'KMST' : 'KMS'
  if (client.version !== version || installed !== server)
    throw new Error(
      `설치 클라이언트 ${installed} ${client.version}와 선택 버전 ${server} ${version}이 다릅니다.`
    )
  return withExtractorLock('스킬 툴팁 만들기', async () => {
    await ensureToolBuilt(() => progress('툴팁 도구 빌드 중'))
    const folder = await skillFolder(server, version)
    await mkdir(folder, { recursive: true })
    const file = join(folder, 'skills.txt')
    await writeFile(file, skillIds.join('\n'))
    progress('클라이언트 읽는 중')
    const failed: string[] = []
    const output = await runProcess(
      dotnetCommand(),
      [
        await pathForWindows(resolveTooltipToolPath()),
        '--render',
        '--wz',
        await pathForWindows(wz),
        '--skills',
        await pathForWindows(file),
        '--output',
        await pathForWindows(folder),
        '--wcr',
        resolveWcr2InstallDir()
      ],
      (line) => {
        const failure = /^ERROR (\d+) /.exec(line)
        if (failure) failed.push(failure[1])
        if (line.startsWith('STATE ')) progress(line.slice(6))
      },
      '스킬 툴팁 만들기'
    )
    const summary = /SUMMARY rendered=(\d+) failed=(\d+)/.exec(output)
    if (!summary) throw new Error('툴팁 생성 결과가 없습니다.')
    const ids = failed.length ? ' (' + failed.join(', ') + ')' : ''
    return `생성 ${summary[1]}개 · 실패 ${summary[2]}개${ids}`
  })
}
