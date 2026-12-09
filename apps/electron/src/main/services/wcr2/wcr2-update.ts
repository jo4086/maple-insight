import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { access, copyFile, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { promisify } from 'node:util'

import { is } from '@electron-toolkit/utils'
import { app } from 'electron'

import type {
  Wcr2Release,
  Wcr2Status,
  Wcr2UpdateProgress,
  Wcr2UpdateResult
} from '../../../shared/wcr2'
import {
  dotnetCommand,
  pathForLocal,
  pathForWindows,
  repositoryRoot,
  resolveWzPath,
  runProcess,
  withExtractorLock
} from '../skills/extractor-runtime'

/**
 * seotbeo WzComparerR2(위컴알) 릴리스를 확인하고, 새 버전을 설치 폴더와 추출기에 반영한다.
 *
 * 업데이트 순서: 릴리스 zip 내려받기(sha256 확인) → 풀기 → 새 DLL을 `lib/<태그>/`에 보관 →
 * 새 DLL로 추출기 시험 빌드 → 이전 추출기와 CSV 결과 비교 → 위컴알 설치 폴더에 덮어쓰기 →
 * `lib/ACTIVE`를 새 태그로 바꾸고 추출기 다시 빌드.
 * 이전 버전 DLL은 지우지 않으므로 `lib/ACTIVE`만 되돌리면 이전 추출기로 돌아간다.
 */

const execFileAsync = promisify(execFile)
const releaseApi = 'https://api.github.com/repos/seotbeo/WzComparerR2/releases/latest'
const tagPattern = /^m\d{8}$/
const assetPattern = /^WCR2_seotbeo_.+\.zip$/i
const dllNames = ['WzComparerR2.WzLib.dll', 'WzComparerR2.Common.dll'] as const
/** zip 안에서 추출기가 쓰는 DLL이 있는 폴더 */
const zipLibDir = join('net8.0-windows', 'Lib')
/** 업데이트한 태그를 설치 폴더에 남겨 다음 실행에서 설치 버전을 바로 읽는다. */
const installMarker = '.maple-insight-release'
const releaseCacheMs = 10 * 60 * 1000

let releaseCache: { at: number; release: Wcr2Release } | null = null

/** 태그끼리 비교한다. 형식이 `m` + 숫자 8자리로 고정이라 문자열 비교가 날짜 순서와 같다. */
export function isNewerTag(candidate: string, current: string | null): boolean {
  if (!tagPattern.test(candidate)) return false
  if (!current || !tagPattern.test(current)) return true
  return candidate > current
}

/** GitHub `releases/latest` 응답에서 필요한 값만 꺼낸다. */
export function parseRelease(value: unknown): Wcr2Release {
  const release = value as {
    tag_name?: unknown
    published_at?: unknown
    html_url?: unknown
    assets?: { name?: unknown; size?: unknown; browser_download_url?: unknown; digest?: unknown }[]
  }
  if (typeof release.tag_name !== 'string' || !tagPattern.test(release.tag_name))
    throw new Error(`위컴알 릴리스 태그 형식이 다릅니다: ${String(release.tag_name)}`)
  const asset = release.assets?.find(
    (item) => typeof item.name === 'string' && assetPattern.test(item.name)
  )
  if (!asset || typeof asset.browser_download_url !== 'string' || typeof asset.size !== 'number')
    throw new Error(`위컴알 릴리스 ${release.tag_name}에 배포 zip이 없습니다.`)
  return {
    tag: release.tag_name,
    publishedAt: typeof release.published_at === 'string' ? release.published_at : '',
    url: typeof release.html_url === 'string' ? release.html_url : '',
    assetName: String(asset.name),
    assetUrl: asset.browser_download_url,
    assetSize: asset.size,
    assetDigest: typeof asset.digest === 'string' ? asset.digest : null
  }
}

export async function fetchLatestWcr2Release(force = false): Promise<Wcr2Release> {
  if (!force && releaseCache && Date.now() - releaseCache.at < releaseCacheMs)
    return releaseCache.release
  const response = await fetch(releaseApi, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'maple-insight-data-studio' },
    signal: AbortSignal.timeout(10_000)
  })
  if (!response.ok) throw new Error(`GitHub 릴리스 조회 실패 (${response.status})`)
  const release = parseRelease(await response.json())
  releaseCache = { at: Date.now(), release }
  return release
}

/** 위컴알 설치 폴더. 환경설정 화면이 생기기 전까지는 환경 변수와 개발 기본값을 쓴다. */
export function resolveWcr2InstallDir(): string {
  return process.env.MAPLE_WCR2_DIR || 'D:\\DownloadFiles\\WzComparerR2'
}

function extractorProjectDir(): string {
  return join(repositoryRoot(), 'tools', 'maple-skill-extractor')
}

async function readActiveVersion(): Promise<string | null> {
  if (!is.dev) return null
  try {
    return (await readFile(join(extractorProjectDir(), 'lib', 'ACTIVE'), 'utf8')).trim() || null
  } catch {
    return null
  }
}

async function sha256File(path: string): Promise<string> {
  return createHash('sha256')
    .update(await readFile(path))
    .digest('hex')
}

/** 설치 폴더의 위컴알 버전. 표시 파일이 없으면 WzLib DLL을 `lib/<태그>/`의 DLL과 맞춰 본다. */
async function detectInstalledVersion(installDir: string): Promise<string | 'missing' | null> {
  const local = await pathForLocal(installDir)
  try {
    await access(local)
  } catch {
    return 'missing'
  }
  try {
    const marked = (await readFile(join(local, installMarker), 'utf8')).trim()
    if (tagPattern.test(marked)) return marked
  } catch {
    // 이 앱으로 업데이트한 적이 없으면 표시 파일이 없다.
  }
  if (!is.dev) return null
  let installedHash: string
  try {
    installedHash = await sha256File(join(local, zipLibDir, dllNames[0]))
  } catch {
    return null
  }
  const libRoot = join(extractorProjectDir(), 'lib')
  for (const entry of await readdir(libRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || !tagPattern.test(entry.name)) continue
    try {
      if ((await sha256File(join(libRoot, entry.name, dllNames[0]))) === installedHash)
        return entry.name
    } catch {
      // 그 버전 폴더에 DLL이 없으면 건너뛴다.
    }
  }
  return null
}

export async function getWcr2Status(force = false): Promise<Wcr2Status> {
  const installDir = resolveWcr2InstallDir()
  const [latestResult, extractorVersion, installedVersion] = await Promise.all([
    fetchLatestWcr2Release(force).then(
      (release) => ({ release, error: null }),
      (error: unknown) => ({ release: null, error: (error as Error).message })
    ),
    readActiveVersion(),
    detectInstalledVersion(installDir)
  ])
  const latestTag = latestResult.release?.tag ?? null
  return {
    latest: latestResult.release,
    releaseError: latestResult.error,
    extractorVersion,
    installDir,
    installedVersion,
    extractorUpdateAvailable:
      latestTag !== null && extractorVersion !== null && isNewerTag(latestTag, extractorVersion),
    installUpdateAvailable:
      latestTag !== null &&
      installedVersion !== 'missing' &&
      isNewerTag(latestTag, installedVersion),
    updateSupported: is.dev
  }
}

async function download(
  release: Wcr2Release,
  target: string,
  onBytes: (received: number) => void
): Promise<void> {
  const response = await fetch(release.assetUrl, {
    headers: { 'User-Agent': 'maple-insight-data-studio' },
    signal: AbortSignal.timeout(10 * 60_000)
  })
  if (!response.ok || !response.body)
    throw new Error(`위컴알 zip 다운로드 실패 (${response.status})`)
  const hash = createHash('sha256')
  let received = 0
  const body = Readable.fromWeb(response.body as unknown as WebReadableStream<Uint8Array>)
  body.on('data', (chunk: Buffer) => {
    hash.update(chunk)
    received += chunk.length
    onBytes(received)
  })
  await pipeline(body, createWriteStream(target))
  if (received !== release.assetSize)
    throw new Error(`위컴알 zip 크기가 다릅니다: ${received} / ${release.assetSize}`)
  const digest = `sha256:${hash.digest('hex')}`
  if (release.assetDigest && release.assetDigest !== digest)
    throw new Error('위컴알 zip의 sha256이 GitHub 값과 다릅니다.')
}

/** Windows 기본 tar(bsdtar)로 zip을 푼다. WSL에서는 tar.exe를 쓴다. */
async function extractZip(zipPath: string, targetDir: string): Promise<void> {
  const tar = process.platform === 'win32' ? 'tar' : 'tar.exe'
  await execFileAsync(
    tar,
    ['-xf', await pathForWindows(zipPath), '-C', await pathForWindows(targetDir)],
    {
      windowsHide: true
    }
  )
}

async function isWcr2Running(): Promise<boolean> {
  const command = process.platform === 'win32' ? 'tasklist' : 'tasklist.exe'
  try {
    const { stdout } = await execFileAsync(
      command,
      ['/FI', 'IMAGENAME eq WzComparerR2.exe', '/FO', 'CSV', '/NH'],
      { windowsHide: true }
    )
    return stdout.toLowerCase().includes('wzcomparerr2.exe')
  } catch {
    return false
  }
}

const summaryPattern = /TABLES_SUMMARY jobs=(\d+) skills=(\d+) levels=(\d+)/
const tableFiles = [
  'ms_job',
  'ms_skill',
  'ms_skillLevel',
  'ms_skillCommon',
  'ms_skillPVPCommon',
  'ms_skillH'
]

type TableSummary = Wcr2UpdateResult['summary']

async function exportTables(extractorDll: string, outputDir: string): Promise<TableSummary> {
  await mkdir(outputDir, { recursive: true })
  const output = await runProcess(
    dotnetCommand(),
    [
      await pathForWindows(extractorDll),
      'export-skill-tables',
      '--wz',
      await pathForWindows(await resolveWzPath()),
      '--output',
      await pathForWindows(outputDir)
    ],
    undefined,
    '위컴알 새 버전 추출기 확인'
  )
  const match = output.match(summaryPattern)
  if (!match) throw new Error('추출기 결과 요약을 읽을 수 없습니다.')
  const [, jobs, skills, levels] = match.map(Number)
  if (jobs === 0 || skills === 0) throw new Error('새 추출기가 직업·스킬을 하나도 읽지 못했습니다.')
  return { jobs, skills, levels }
}

async function sameTables(left: string, right: string): Promise<boolean> {
  for (const name of tableFiles) {
    const [a, b] = await Promise.all([
      readFile(join(left, `${name}.csv`)),
      readFile(join(right, `${name}.csv`))
    ])
    if (!a.equals(b)) return false
  }
  return true
}

async function buildExtractor(tag: string, outputDir?: string): Promise<void> {
  const project = await pathForWindows(join(extractorProjectDir(), 'maple-skill-extractor.csproj'))
  const args = ['build', project, '-c', 'Debug', '-v', 'q', '-nologo', `-p:WcrLibVersion=${tag}`]
  // 시험 빌드는 출력과 중간 파일을 따로 두어 지금 쓰는 추출기를 건드리지 않는다.
  if (outputDir)
    args.push(
      '-o',
      await pathForWindows(join(outputDir, 'bin')),
      `-p:IntermediateOutputPath=${await pathForWindows(join(outputDir, 'obj'))}\\`
    )
  await runProcess(dotnetCommand(), args, undefined, `추출기 빌드(${tag})`)
}

/** 새 DLL을 `lib/<태그>/`에 보관한다. 이미 있으면 내용이 같은지만 확인하고 덮어쓰지 않는다. */
async function storeDlls(tag: string, sourceLibDir: string): Promise<boolean> {
  const targetDir = join(extractorProjectDir(), 'lib', tag)
  let created = false
  await mkdir(targetDir, { recursive: true })
  for (const name of dllNames) {
    const source = join(sourceLibDir, name)
    const target = join(targetDir, name)
    try {
      if ((await sha256File(target)) !== (await sha256File(source)))
        throw new Error(`lib/${tag}/${name}이 이미 있고 내용이 다릅니다. 직접 확인하세요.`)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      await copyFile(source, target)
      created = true
    }
  }
  return created
}

export async function updateWcr2(
  onProgress: (progress: Wcr2UpdateProgress) => void
): Promise<Wcr2UpdateResult> {
  if (!is.dev)
    throw new Error('위컴알 업데이트는 추출기를 다시 빌드해야 해서 지금은 개발 실행에서만 됩니다.')
  return withExtractorLock('위컴알 업데이트', async () => {
    const release = await fetchLatestWcr2Release(true)
    const { tag } = release
    const installDir = resolveWcr2InstallDir()
    const installLocal = await pathForLocal(installDir)
    if (await isWcr2Running()) throw new Error('위컴알이 실행 중입니다. 종료한 뒤 다시 시도하세요.')

    const progress = (phase: Wcr2UpdateProgress['phase'], receivedBytes = 0): void =>
      onProgress({ tag, phase, receivedBytes, totalBytes: release.assetSize })
    const workDir = join(app.getPath('temp'), 'maple-insight-wcr2', tag)
    await rm(workDir, { recursive: true, force: true })
    await mkdir(workDir, { recursive: true })
    const notes: string[] = []

    progress('downloading')
    const zipPath = join(workDir, release.assetName)
    await download(release, zipPath, (received) => progress('downloading', received))

    progress('extracting')
    const staging = join(workDir, 'release')
    await mkdir(staging, { recursive: true })
    await extractZip(zipPath, staging)
    const stagingLib = join(staging, zipLibDir)
    for (const name of dllNames) await access(join(stagingLib, name))
    if (await storeDlls(tag, stagingLib))
      notes.push(
        `tools/maple-skill-extractor/lib/${tag}/에 새 DLL을 보관했습니다. 확인 후 커밋하세요.`
      )

    progress('building')
    const candidateDir = join(workDir, 'candidate')
    await buildExtractor(tag, candidateDir)

    progress('verifying')
    const summary = await exportTables(
      join(candidateDir, 'bin', 'maple-skill-extractor.dll'),
      join(workDir, 'tables-new')
    )
    const previousVersion = await readActiveVersion()
    let previousSummary: TableSummary | null = null
    let identicalToPrevious: boolean | null = null
    const activeDll = join(
      extractorProjectDir(),
      'bin',
      'Debug',
      'net8.0-windows',
      'maple-skill-extractor.dll'
    )
    try {
      await access(activeDll)
      previousSummary = await exportTables(activeDll, join(workDir, 'tables-previous'))
      identicalToPrevious = await sameTables(
        join(workDir, 'tables-new'),
        join(workDir, 'tables-previous')
      )
    } catch (error) {
      notes.push(`이전 추출기 결과와 비교하지 못했습니다: ${(error as Error).message}`)
    }

    progress('installing')
    // zip에는 Setting.config와 업데이터가 없어 사용자 설정은 그대로 남는다.
    await cp(staging, installLocal, { recursive: true, force: true })
    await writeFile(join(installLocal, installMarker), `${tag}\n`)

    progress('activating')
    let activated = false
    if (previousVersion !== tag) {
      const activeFile = join(extractorProjectDir(), 'lib', 'ACTIVE')
      await writeFile(activeFile, `${tag}\n`)
      try {
        await buildExtractor(tag)
        activated = true
        notes.push(
          `추출기 사용 버전을 ${previousVersion ?? '없음'} → ${tag}로 바꿨습니다. lib/ACTIVE를 커밋하세요.`
        )
      } catch (error) {
        if (previousVersion) await writeFile(activeFile, `${previousVersion}\n`)
        throw error
      }
    }
    if (identicalToPrevious === false)
      notes.push('새 DLL의 CSV 결과가 이전과 다릅니다. 버전 비교로 차이를 확인하세요.')

    await rm(workDir, { recursive: true, force: true })
    releaseCache = null
    return {
      tag,
      installed: true,
      activated,
      identicalToPrevious,
      summary,
      previousSummary,
      notes
    }
  })
}
