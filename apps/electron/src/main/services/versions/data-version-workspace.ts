import { once } from 'node:events'
import { createReadStream, createWriteStream } from 'node:fs'
import { access, copyFile, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'

import type { DataDirectoryConversionSummary } from '../../../shared/data-import'

import { readPatchManifest, recordMinorPatch } from './patch-history'

export type PreparedDataVersionWorkspace = {
  alreadySaved?: boolean
  savedReleasedOn?: string | null
  stagingDirectory: string
  versionDirectory: string
  csvDirectory: string
  jsonDirectory: string
  manifestPath: string
  legacySourceDirectory?: string
  backupDirectory?: string
}

export type PrepareDataVersionWorkspaceOptions = {
  patch?: { minor: number; patchedAt: string }
  dataRoot: string
  sessionId: string
  sourceDirectory: string
  conversion: DataDirectoryConversionSummary
  environment: 'test' | 'production'
  releasedOn: string | null
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

function normalizeManagedRelativePath(relativePath: string): string {
  return relativePath.startsWith('csv/') ? relativePath.slice('csv/'.length) : relativePath
}

async function writeChunk(
  output: ReturnType<typeof createWriteStream>,
  chunk: string
): Promise<void> {
  if (!output.write(chunk)) await once(output, 'drain')
}

async function convertNdjsonToJsonArray(sourcePath: string, outputPath: string): Promise<void> {
  await mkdir(dirname(outputPath), { recursive: true })
  const input = createReadStream(sourcePath, { encoding: 'utf8' })
  const lines = createInterface({ input, crlfDelay: Infinity })
  const output = createWriteStream(outputPath, { encoding: 'utf8', flags: 'wx' })
  output.on('error', () => undefined)

  try {
    await writeChunk(output, '[\n')
    let first = true
    for await (const line of lines) {
      if (!line) continue
      // 사람이 읽고 검토할 수 있도록 레코드마다 필드를 한 줄씩, 2칸 들여쓰기로 쓴다.
      const record = JSON.stringify(JSON.parse(line), null, 2).replace(/\n/g, '\n  ')
      await writeChunk(output, `${first ? '' : ',\n'}  ${record}`)
      first = false
    }
    output.end('\n]\n')
    await once(output, 'finish')
  } catch (error) {
    input.destroy()
    output.destroy()
    throw error
  } finally {
    lines.close()
  }
}

export async function prepareDataVersionWorkspace(
  options: PrepareDataVersionWorkspaceOptions
): Promise<PreparedDataVersionWorkspace> {
  const versionDirectory = join(
    options.dataRoot,
    options.environment,
    options.conversion.targetVersion
  )
  const versionDirectoryExists = await pathExists(versionDirectory)
  const isLegacySourceDirectory =
    versionDirectoryExists && resolve(options.sourceDirectory) === resolve(versionDirectory)
  const stagingDirectory = join(options.dataRoot, '.staging', options.sessionId)
  const savedManifest = join(versionDirectory, 'manifest.json')
  if (versionDirectoryExists && (!isLegacySourceDirectory || (await pathExists(savedManifest)))) {
    const conflict = new Error(
      `${options.conversion.targetVersion}은 다른 내용으로 이미 저장되어 있습니다`
    )
    const saved = await readPatchManifest(savedManifest).catch(() => null)
    if (!saved || !Array.isArray(saved.manifest.files)) throw conflict
    const hashes = new Map<string, string>()
    for (const file of options.conversion.files) {
      const source = 'csv/' + normalizeManagedRelativePath(file.relativePath)
      if (hashes.has(source)) throw conflict
      hashes.set(source, file.sha256)
    }
    const changed: string[] = []
    const seen = new Set<string>()
    for (const file of saved.manifest.files) {
      if (!file || typeof file.source !== 'string' || !file.sha256 || seen.has(file.source))
        throw conflict
      seen.add(file.source)
      if (hashes.get(file.source) !== file.sha256) changed.push(file.source)
      hashes.delete(file.source)
    }
    changed.push(...hashes.keys())
    if (options.patch) {
      await recordMinorPatch(savedManifest, saved, options.patch, changed)
      if (changed.length) {
        const names = changed.map(normalizeManagedRelativePath).join(', ')
        throw new Error(
          `마이너 패치 ${options.patch.minor}로 데이터가 바뀌었습니다: ${names} · 별도 버전 저장은 아직 지원하지 않습니다`
        )
      }
    } else if (changed.length) throw conflict
    return {
      alreadySaved: true,
      savedReleasedOn: saved.releasedOn,
      stagingDirectory,
      versionDirectory,
      csvDirectory: join(versionDirectory, 'csv'),
      jsonDirectory: join(versionDirectory, 'json'),
      manifestPath: savedManifest
    }
  }

  const csvDirectory = join(stagingDirectory, 'csv')
  const jsonDirectory = join(stagingDirectory, 'json')
  const manifestPath = join(stagingDirectory, 'manifest.json')
  await mkdir(join(options.dataRoot, '.staging'), { recursive: true })
  await mkdir(join(options.dataRoot, options.environment), { recursive: true })
  await mkdir(stagingDirectory)
  await mkdir(csvDirectory)
  await mkdir(jsonDirectory, { recursive: true })

  try {
    for (const file of options.conversion.files) {
      const relativePath = normalizeManagedRelativePath(file.relativePath)
      const csvPath = join(csvDirectory, ...relativePath.split('/'))
      const jsonPath = join(jsonDirectory, ...relativePath.replace(/\.csv$/i, '.json').split('/'))
      const sourcePath = join(options.sourceDirectory, ...file.relativePath.split('/'))
      await mkdir(dirname(csvPath), { recursive: true })
      await copyFile(sourcePath, csvPath)
      await convertNdjsonToJsonArray(file.outputPath, jsonPath)
    }

    const manifest = {
      version: options.conversion.targetVersion,
      environment: options.environment,
      releasedOn: options.releasedOn,
      status: 'converted',
      totalFiles: options.conversion.totalFiles,
      totalRecords: options.conversion.totalRecords,
      files: options.conversion.files.map((file) => {
        const relativePath = normalizeManagedRelativePath(file.relativePath)
        return {
          source: `csv/${relativePath}`,
          output: `json/${relativePath.replace(/\.csv$/i, '.json')}`,
          records: file.convertedRecords,
          sha256: file.sha256
        }
      })
    }
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')

    return {
      stagingDirectory,
      versionDirectory,
      csvDirectory: join(versionDirectory, 'csv'),
      jsonDirectory: join(versionDirectory, 'json'),
      manifestPath: join(versionDirectory, 'manifest.json'),
      ...(isLegacySourceDirectory
        ? {
            legacySourceDirectory: versionDirectory,
            backupDirectory: join(options.dataRoot, '.backup', options.sessionId)
          }
        : {})
    }
  } catch (error) {
    await rm(stagingDirectory, { recursive: true, force: true })
    throw error
  }
}

export async function commitDataVersionWorkspace(
  prepared: PreparedDataVersionWorkspace
): Promise<void> {
  if (prepared.alreadySaved) return
  if (!prepared.legacySourceDirectory || !prepared.backupDirectory) {
    await rename(prepared.stagingDirectory, prepared.versionDirectory)
    return
  }

  await mkdir(dirname(prepared.backupDirectory), { recursive: true })
  await rename(prepared.legacySourceDirectory, prepared.backupDirectory)
  try {
    await rename(prepared.stagingDirectory, prepared.versionDirectory)
  } catch (error) {
    await rename(prepared.backupDirectory, prepared.legacySourceDirectory)
    throw error
  }
  await rm(prepared.backupDirectory, { recursive: true, force: true }).catch(() => undefined)
}

export async function discardDataVersionWorkspace(
  prepared: Pick<PreparedDataVersionWorkspace, 'stagingDirectory' | 'alreadySaved'>
): Promise<void> {
  if (prepared.alreadySaved) return
  await rm(prepared.stagingDirectory, { recursive: true, force: true })
}
