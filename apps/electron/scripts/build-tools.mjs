// 배포본에 넣을 .NET 도구(스킬 추출기, 패치 툴팁 비교 도구)를 dist-tools/에 publish한다.
// electron-builder가 extraResources로 resources/skill-extractor, resources/tooltip-compare에 복사한다.
// Windows(dotnet) 또는 WSL(dotnet.exe)에서 실행한다. 툴팁 도구는 빌드 때 위컴알 설치 폴더(MAPLE_WCR2_DIR)를 참조한다.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repo = resolve(app, '../..')
const wsl =
  process.platform === 'linux' &&
  readFileSync('/proc/version', 'utf8').toLowerCase().includes('microsoft')
if (process.platform !== 'win32' && !wsl)
  throw new Error('.NET 도구는 Windows 또는 WSL에서 빌드한다.')
const dotnet = process.env.MAPLE_DOTNET_EXE || (wsl ? 'dotnet.exe' : 'dotnet')
const win = (path) =>
  wsl ? execFileSync('wslpath', ['-w', path], { encoding: 'utf8' }).trim() : path
const wcr = process.env.MAPLE_WCR2_DIR || 'D:\\DownloadFiles\\WzComparerR2'

const tools = [
  {
    name: 'skill-extractor',
    project: 'tools/maple-skill-extractor/maple-skill-extractor.csproj',
    entry: 'maple-skill-extractor.dll'
  },
  {
    name: 'tooltip-compare',
    project: 'tools/maple-tooltip-compare/maple-tooltip-compare.csproj',
    entry: 'maple-tooltip-compare.dll'
  }
]

for (const tool of tools) {
  const output = join(app, 'dist-tools', tool.name)
  console.log(`publish ${tool.name}`)
  execFileSync(
    dotnet,
    [
      'publish',
      win(join(repo, tool.project)),
      '-c',
      'Release',
      '--no-self-contained',
      '-v',
      'q',
      '-nologo',
      '-o',
      win(output),
      `-p:WcrInstallDir=${wcr}`
    ],
    { stdio: 'inherit' }
  )
  if (!existsSync(join(output, tool.entry)))
    throw new Error(`${tool.name}: ${tool.entry}가 만들어지지 않았다.`)
}
