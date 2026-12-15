import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { posix, win32 } from 'node:path'
import { promisify } from 'node:util'

import type { InstalledClientVersion } from '../../../shared/skill-images'

const execFileAsync = promisify(execFile)
const patchUrlPattern = /\/(Patch|PatchT)\/(\d{3,5})\//g
const patchStepPattern = /\((\d{3,5})_\d+\s*->\s*(\d{3,5})_(\d+)\)/g

export function parsePatchDetails(text: string, modified: Date) {
  const step = [...text.matchAll(patchStepPattern)].at(-1)
  const minor = step ? Number(step[3]) : null
  const patchKind =
    minor && step && Number(step[1]) === Number(step[2]) ? ('minor' as const) : ('regular' as const)
  const stamp = /\b(\d{2}-\d{2})[ \t]+\d{2}:\d{2}\b/.exec(text)
  const today = [modified.getMonth() + 1, modified.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
  const day = stamp?.[1] ?? today
  const year = modified.getFullYear() - Number(day > today)
  const candidate = year + '-' + day
  const date = new Date(candidate)
  const patchedAt =
    Number.isFinite(date.getTime()) && date.toISOString().startsWith(candidate)
      ? candidate
      : modified.getFullYear() + '-' + today
  return { minor, patchKind, patchedAt }
}

export type PatcherLogVersion =
  | { server: 'live' | 'test'; version: string }
  /** 테스트 서버인데 번호가 `1xxx` 형식이 아니라 버전으로 바꾸지 못한 경우 */
  | { server: 'test'; version: null; patch: string }

/**
 * Patcher.log에서 마지막으로 적힌 패치 번호를 읽는다. 로그는 CP949라 ASCII 부분만 읽는다.
 * - 본섭 `[URL] Patch : .../Patch/00421/` → 1.2.421
 * - 테스트 서버 `.../PatchT/01192/` → 앞자리 1은 테스트 서버 표시, 나머지가 버전이라 1.2.192
 *   (MapleT 설치일 2025-08-16과 KMST 1.2.192 업데이트 공지 2025-08-14가 맞는다)
 * URL이 없으면 `(00421_03 -> 00421_04)`의 목표 번호를 본섭 번호로 본다.
 */
export function parsePatcherLogVersion(text: string): PatcherLogVersion | null {
  const url = [...text.matchAll(patchUrlPattern)].at(-1)
  if (url) {
    const patch = Number(url[2])
    if (url[1] === 'Patch') return { server: 'live', version: `1.2.${patch}` }
    return patch >= 1000 && patch < 2000
      ? { server: 'test', version: `1.2.${patch - 1000}` }
      : { server: 'test', version: null, patch: String(patch) }
  }
  const step = [...text.matchAll(patchStepPattern)].at(-1)?.[2]
  return step === undefined ? null : { server: 'live', version: `1.2.${Number(step)}` }
}

/** `<클라이언트>/Data/Base/Base.wz` 경로에서 클라이언트 루트의 Patcher.log 경로를 구한다. */
export function patcherLogPathFromWzPath(wzPath: string): string {
  const path = /^[a-z]:[\\/]/i.test(wzPath) || wzPath.startsWith('\\\\') ? win32 : posix
  return path.join(path.dirname(path.dirname(path.dirname(wzPath))), 'Patcher.log')
}

async function readablePath(path: string): Promise<string> {
  if (process.platform === 'win32' || !/^[a-z]:[\\/]/i.test(path)) return path
  const { stdout } = await execFileAsync('wslpath', ['-u', path])
  return stdout.trim()
}

export async function detectInstalledClientVersion(
  wzPath: string
): Promise<InstalledClientVersion> {
  let logPath: string
  try {
    logPath = await readablePath(patcherLogPathFromWzPath(wzPath))
  } catch {
    return { status: 'unknown', reason: 'Patcher.log 경로를 변환하지 못했습니다.' }
  }
  try {
    const [bytes, stats] = await Promise.all([readFile(logPath), stat(logPath)])
    const text = bytes.toString('latin1')
    const parsed = parsePatcherLogVersion(text)
    if (!parsed)
      return { status: 'unknown', reason: 'Patcher.log에서 패치 번호를 찾지 못했습니다.' }
    if (parsed.version === null)
      return {
        status: 'unknown',
        reason: `테스트 서버 패치 번호(PatchT ${parsed.patch})를 버전으로 바꾸지 못했습니다.`
      }
    return {
      status: 'detected',
      server: parsed.server,
      version: parsed.version,
      ...parsePatchDetails(text, stats.mtime),
      loggedAt: stats.mtime.toISOString()
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return { status: 'unknown', reason: '클라이언트 폴더에 Patcher.log가 없습니다.' }
    throw error
  }
}
