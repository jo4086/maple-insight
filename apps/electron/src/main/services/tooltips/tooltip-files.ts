import { win32 } from 'node:path'

import type {
  TooltipClient,
  TooltipImage,
  TooltipKind,
  TooltipRunProgress
} from '../../../shared/patch-tooltips'

/** 비교 도구 결과 파일 이름 · 진행 줄 · 결과 이름 규칙(Electron 없이 시험할 수 있게 따로 둔다) */
const kindBySuffix: Record<string, TooltipKind> = {
  변경: 'changed',
  추가: 'added',
  삭제: 'removed'
}
const imagePattern = /^스킬_(\d+)(?:\[(.+)\])?_(변경|추가|삭제)\.png$/
/** 결과 폴더 이름: 경로 구분자 · 상위 이동 · Windows 금지 문자는 받지 않는다 */
const namePattern = /^(?!\.)[^\\/:*?"<>|]{1,80}$/

export function isValidResultName(name: string): boolean {
  return namePattern.test(name) && name.trim() === name && name !== '..'
}

export function parseTooltipImage(file: string): TooltipImage | null {
  const match = imagePattern.exec(file)
  if (!match) return null
  return { file, skillId: match[1], job: match[2] ?? null, kind: kindBySuffix[match[3]] }
}

/** 도구 진행 줄. STATE 「850/850 스킬: 500061080」처럼 개수가 있으면 done/total을 넣는다. */
export function parseProgressLine(line: string): TooltipRunProgress | null {
  if (line.startsWith('LOADED')) return { phase: 'compare', message: '비교 시작' }
  if (!line.startsWith('STATE ')) return null
  const message = line.slice(6).trim()
  const count = /^(\d+)\/(\d+)/.exec(message)
  return count
    ? { phase: 'compare', message, done: Number(count[1]), total: Number(count[2]) }
    : { phase: 'compare', message }
}

export function clientLabel(
  server: TooltipClient['server'],
  version: string | null,
  folder: string
): string {
  if (!server || !version) return win32.basename(folder.replace(/[\\/]+$/, '')) || folder
  return `${server === 'test' ? 'KMST' : 'KMS'}-${version}`
}

/** 클라이언트 폴더 아래 `Data` 또는 `Data\\Base`를 골랐으면 클라이언트 폴더로 올린다. */
export function clientRoot(folder: string): string {
  const trimmed = folder.replace(/[\\/]+$/, '')
  const match = /^(.*?)[\\/]Data(?:[\\/]Base)?$/i.exec(trimmed)
  return match && match[1] ? match[1] : trimmed
}
