import { randomUUID } from 'node:crypto'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { MinorPatch } from '../../../shared/data-versions'

export async function readPatchManifest(path: string) {
  const manifest = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>
  const history = manifest.minorPatches ?? []
  if (
    !Array.isArray(history) ||
    !history.every(
      (p) =>
        p && Number.isSafeInteger(p.minor) && (p.result === 'changed' || p.result === 'unchanged')
    )
  )
    throw new Error('마이너 패치 기록을 읽을 수 없습니다.')
  const date = manifest.releasedOn
  return {
    manifest,
    releasedOn: typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    patches: history as MinorPatch[]
  }
}

export async function savedPatchInfo(root: string, environment: string, version: string) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null
  try {
    const { releasedOn, patches } = await readPatchManifest(
      join(root, environment, version, 'manifest.json')
    )
    return { releasedOn, patches }
  } catch {
    return null
  }
}

export async function recordMinorPatch(
  path: string,
  saved: Awaited<ReturnType<typeof readPatchManifest>>,
  patch: Pick<MinorPatch, 'minor' | 'patchedAt'>,
  files: string[]
): Promise<void> {
  const entry: MinorPatch = {
    minor: patch.minor,
    patchedAt: patch.patchedAt,
    checkedAt: new Date().toISOString(),
    result: files.length ? 'changed' : 'unchanged',
    files
  }
  const minorPatches = [...saved.patches.filter((p) => p.minor !== patch.minor), entry]
  const temporary = path + '.' + randomUUID() + '.tmp'
  await writeFile(temporary, JSON.stringify({ ...saved.manifest, minorPatches }, null, 2) + '\n', {
    flag: 'wx'
  })
  await rename(temporary, path)
}
