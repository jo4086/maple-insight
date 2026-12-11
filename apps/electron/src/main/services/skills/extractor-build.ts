import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { is } from '@electron-toolkit/utils'

import {
  dotnetCommand,
  pathForWindows,
  repositoryRoot,
  resolveExtractorPath,
  runProcess
} from './extractor-runtime'

/**
 * 개발 실행의 추출기 빌드 결과물(`bin/`)은 git에 없다. git으로 소스나 `lib/ACTIVE`가 바뀌어도
 * 아무도 다시 빌드하지 않으면 낡은 추출기가 돈다(예: 새 하위 명령을 모르는 DLL).
 * 그래서 추출 직전에 결과물이 입력보다 오래됐는지 보고, 오래됐으면 다시 빌드한다.
 */

export function extractorProjectDir(): string {
  return join(repositoryRoot(), 'tools', 'maple-skill-extractor')
}

export async function readActiveExtractorTag(): Promise<string | null> {
  try {
    return (await readFile(join(extractorProjectDir(), 'lib', 'ACTIVE'), 'utf8')).trim() || null
  } catch {
    return null
  }
}

export async function buildExtractor(tag: string, outputDir?: string): Promise<void> {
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

async function newestInputTime(tag: string | null): Promise<number> {
  const projectDir = extractorProjectDir()
  const files = (await readdir(projectDir))
    .filter((name) => name.endsWith('.cs') || name.endsWith('.csproj'))
    .map((name) => join(projectDir, name))
  files.push(join(projectDir, 'lib', 'ACTIVE'))
  if (tag) {
    const libDir = join(projectDir, 'lib', tag)
    for (const name of await readdir(libDir).catch(() => [] as string[]))
      files.push(join(libDir, name))
  }
  const times = await Promise.all(files.map(async (file) => (await stat(file)).mtimeMs))
  return Math.max(...times)
}

/** 개발 실행에서 추출기 결과물이 없거나 소스·DLL보다 오래됐으면 true. 배포본과 경로 지정 시는 늘 false. */
export async function extractorBuildStale(): Promise<boolean> {
  if (!is.dev || process.env.MAPLE_SKILL_EXTRACTOR_DLL) return false
  const tag = await readActiveExtractorTag()
  const built = await stat(resolveExtractorPath()).catch(() => null)
  if (!built) return true
  return built.mtimeMs < (await newestInputTime(tag))
}

/** 추출기 잠금 안에서 부른다. 낡았으면 지금 쓰는 위치에 다시 빌드한다. */
export async function ensureExtractorBuilt(): Promise<void> {
  if (!(await extractorBuildStale())) return
  const tag = await readActiveExtractorTag()
  if (!tag)
    throw new Error('tools/maple-skill-extractor/lib/ACTIVE가 없어 추출기를 빌드할 수 없습니다.')
  await buildExtractor(tag)
}
