import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'

import type { RawDataValue } from '../../../shared/raw-data-diff'
import { pageSize, type PreviewRequest, type PreviewPage } from '../../../shared/raw-data-preview'

import {
  assertNoSymlinks,
  readRawInput,
  resolveRawVersion,
  versionJsonDirectory
} from './raw-data-diff-service'

type Resolver = Parameters<typeof resolveRawVersion>[1]

async function directory(root: string, version: string, resolver?: Resolver): Promise<string> {
  const location = await resolveRawVersion(version, resolver)
  const path = versionJsonDirectory(root, location.environment, version)
  await assertNoSymlinks(root, path, false)
  return path
}

function validFile(name: string): boolean {
  return typeof name === 'string' && name.endsWith('.json') && !/[\\/:\0]/.test(name)
}

export async function listPreviewFiles(
  root: string,
  request: { version: string },
  resolver?: Resolver
): Promise<string[]> {
  const entries = await readdir(await directory(root, request?.version, resolver), {
    withFileTypes: true
  })
  return entries
    .filter((entry) => entry.isFile() && validFile(entry.name))
    .map((entry) => entry.name)
    .sort()
}

async function loadFile(root: string, path: string) {
  const bytes = await readRawInput(root, path)
  const json: RawDataValue = JSON.parse(bytes.toString('utf8'))
  const records: RawDataValue[] = Array.isArray(json) ? json : [json]
  return { records, search: records.map((record) => JSON.stringify(record).toLowerCase()) }
}

export function createPreviewReader() {
  let cached: { key: string; data: ReturnType<typeof loadFile> } | undefined
  return async (
    root: string,
    request: PreviewRequest,
    resolver?: Resolver
  ): Promise<PreviewPage> => {
    if (
      !request ||
      !validFile(request.filename) ||
      typeof request.query !== 'string' ||
      !Number.isSafeInteger(request.page) ||
      request.page < 1 ||
      request.pageSize !== pageSize
    )
      throw new Error('Invalid preview request')
    const path = join(await directory(root, request.version, resolver), request.filename)
    await assertNoSymlinks(root, path, false)
    const stat = await lstat(path)
    if (!stat.isFile()) throw new Error('Expected JSON file')
    const key = JSON.stringify([path, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs])
    if (cached?.key !== key) {
      const data = loadFile(root, path)
      cached = { key, data }
      void data.catch(() => {
        if (cached?.data === data) cached = undefined
      })
    }
    const { records, search } = await cached.data
    const query = request.query.trim().toLowerCase()
    const matches = query ? records.filter((_, index) => search[index].includes(query)) : records
    const total = matches.length
    const page = Math.min(request.page, Math.max(1, Math.ceil(total / pageSize)))
    return { total, page, items: matches.slice((page - 1) * pageSize, page * pageSize) }
  }
}
