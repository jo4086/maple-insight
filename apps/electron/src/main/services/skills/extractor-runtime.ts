import { execFile, spawn } from 'node:child_process'
import { access, readFile } from 'node:fs/promises'
import { join, resolve, win32 } from 'node:path'
import { promisify } from 'node:util'

import { is } from '@electron-toolkit/utils'
import { app } from 'electron'

/**
 * Windows용 .NET 추출기(`tools/maple-skill-extractor`)를 실행하는 공통 부분.
 * 스킬 이미지 추출과 직업·스킬 CSV 내보내기가 함께 쓴다.
 */

const execFileAsync = promisify(execFile)
/** 오류 메시지에 쓸 출력 끝부분만 남긴다. 전체 추출은 출력이 길어 전부 보관하지 않는다. */
const outputTailLimit = 64_000

export function repositoryRoot(): string {
  return resolve(app.getAppPath(), '../..')
}

/** 넥슨 런처가 남기는 본섭 클라이언트 제거 정보. `InstallLocation`이 설치 폴더다. */
const mapleUninstallKey =
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Maple'

/** `reg query` 출력에서 `InstallLocation` 값을 꺼낸다. */
export function parseInstallLocation(output: string): string | null {
  const match = output.match(/^\s*InstallLocation\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/m)
  return match ? match[1] : null
}

let registryWzPath: Promise<string | null> | undefined

/** Windows 레지스트리에서 본섭 설치 폴더를 찾아 `Data\\Base\\Base.wz` 경로를 만든다. WSL에서는 reg.exe를 쓴다. */
function findWzPathInRegistry(): Promise<string | null> {
  registryWzPath ??= (async () => {
    if (process.platform !== 'win32') {
      const kernel = await readFile('/proc/version', 'utf8').catch(() => '')
      if (!kernel.toLowerCase().includes('microsoft')) return null
    }
    try {
      const { stdout } = await execFileAsync(
        process.platform === 'win32' ? 'reg' : 'reg.exe',
        ['query', mapleUninstallKey, '/v', 'InstallLocation'],
        { encoding: 'buffer', windowsHide: true }
      )
      // reg 출력은 시스템 코드 페이지(한국어 Windows는 CP949)다.
      const location = parseInstallLocation(new TextDecoder('euc-kr').decode(stdout))
      return location ? win32.join(location, 'Data', 'Base', 'Base.wz') : null
    } catch {
      return null
    }
  })()
  return registryWzPath
}

/**
 * 설치된 본섭 클라이언트의 Base.wz 경로.
 * 순서: `MAPLE_SKILL_WZ_PATH` → Windows 레지스트리의 설치 위치 → 이전 WSL 개발 기본값.
 * WSL에서는 레지스트리 결과가 Windows 경로(`D:\\...`)로 돌아오며, 호출하는 쪽이 필요하면 변환한다.
 */
export async function resolveWzPath(): Promise<string> {
  if (process.env.MAPLE_SKILL_WZ_PATH) return process.env.MAPLE_SKILL_WZ_PATH
  const fromRegistry = await findWzPathInRegistry()
  if (fromRegistry) return fromRegistry
  if (is.dev && process.platform === 'linux') return '/mnt/d/Game/Maple/Data/Base/Base.wz'
  throw new Error(
    '설치된 메이플스토리를 찾지 못했습니다. 레지스트리에 설치 위치가 없으면 MAPLE_SKILL_WZ_PATH로 Base.wz 경로를 지정하세요.'
  )
}

export function resolveExtractorPath(): string {
  if (process.env.MAPLE_SKILL_EXTRACTOR_DLL) return process.env.MAPLE_SKILL_EXTRACTOR_DLL
  if (is.dev)
    return join(
      repositoryRoot(),
      'tools/maple-skill-extractor/bin/Debug/net8.0-windows/maple-skill-extractor.dll'
    )
  return join(process.resourcesPath, 'skill-extractor', 'maple-skill-extractor.dll')
}

export function isWindowsPath(path: string): boolean {
  return /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\')
}

export async function pathForWindows(path: string): Promise<string> {
  if (process.platform === 'win32' || isWindowsPath(path)) return path
  const kernel = await readFile('/proc/version', 'utf8')
  if (!kernel.toLowerCase().includes('microsoft'))
    throw new Error('Windows 스킬 추출기는 WSL 또는 Windows에서 실행해야 합니다.')
  const { stdout } = await execFileAsync('wslpath', ['-w', path])
  return stdout.trim()
}

/** Windows 경로(`D:\\...`)를 이 프로세스가 읽을 수 있는 경로로 바꾼다. WSL에서는 `/mnt/d/...`가 된다. */
export async function pathForLocal(path: string): Promise<string> {
  if (process.platform === 'win32' || !isWindowsPath(path)) return path
  const { stdout } = await execFileAsync('wslpath', ['-u', path])
  return stdout.trim()
}

let extractorBusy: string | null = null

/**
 * 추출기 실행과 추출기 교체(위컴알 업데이트)를 한 번에 하나만 하도록 막는다.
 * 업데이트가 추출기 빌드 결과물을 덮어쓰는 동안 추출이 돌면 안 되기 때문이다.
 */
export async function withExtractorLock<T>(label: string, task: () => Promise<T>): Promise<T> {
  if (extractorBusy)
    throw new Error(`${extractorBusy} 작업이 진행 중입니다. 끝난 뒤 다시 시도하세요.`)
  extractorBusy = label
  try {
    return await task()
  } finally {
    extractorBusy = null
  }
}

export function dotnetCommand(): string {
  return process.env.MAPLE_DOTNET_EXE || (process.platform === 'win32' ? 'dotnet' : 'dotnet.exe')
}

/** WZ 경로와 추출기 경로를 확인하고 Windows 경로로 바꾼다. */
export async function resolveExtractorPaths(
  wzOverride?: string
): Promise<{ wzPath: string; extractorPath: string }> {
  const wzPath = wzOverride ?? (await resolveWzPath())
  const extractorPath = resolveExtractorPath()
  if (!isWindowsPath(wzPath)) await access(wzPath)
  if (!isWindowsPath(extractorPath)) await access(extractorPath)
  const [windowsWzPath, windowsExtractorPath] = await Promise.all([
    pathForWindows(wzPath),
    pathForWindows(extractorPath)
  ])
  return { wzPath: windowsWzPath, extractorPath: windowsExtractorPath }
}

export function runProcess(
  command: string,
  args: string[],
  onLine?: (line: string) => void,
  failureLabel = '스킬 이미지 추출'
): Promise<string> {
  return new Promise((resolveOutput, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let output = ''
    const pending = { stdout: '', stderr: '' }
    const append = (stream: keyof typeof pending, chunk: Buffer): void => {
      const text = chunk.toString('utf8')
      output = (output + text).slice(-outputTailLimit)
      if (!onLine) return
      const lines = (pending[stream] + text).split(/\r?\n/)
      pending[stream] = lines.pop() ?? ''
      for (const line of lines) if (line) onLine(line)
    }
    child.stdout.on('data', (chunk: Buffer) => append('stdout', chunk))
    child.stderr.on('data', (chunk: Buffer) => append('stderr', chunk))
    child.on('error', reject)
    child.on('close', (code) => {
      if (onLine) for (const line of Object.values(pending)) if (line) onLine(line)
      if (code === 0) resolveOutput(output)
      else
        reject(
          new Error(
            `${failureLabel} 실패 (${code}): ${output.trim().split('\n').slice(-8).join('\n')}`
          )
        )
    })
  })
}
