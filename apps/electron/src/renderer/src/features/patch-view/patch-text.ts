import type { PatchNoticeLine, PatchSkill } from '../../../../shared/patch-view'

export type Segment = { text: string; kind: 'plain' | 'from' | 'to' }

/** 공지 줄의 「A에서 B로」를 이전 값(취소선) · 새 값(강조)으로 나눈다. */
export function noticeSegments({ text, numbers }: PatchNoticeLine): Segment[] {
  const out: Segment[] = []
  let cursor = 0
  for (const { from, to } of numbers) {
    const i = text.indexOf(from, cursor)
    if (i < 0) continue
    const j = text.indexOf(to, i + from.length)
    if (j < 0) continue
    if (i > cursor) out.push({ text: text.slice(cursor, i), kind: 'plain' })
    out.push({ text: from, kind: 'from' })
    if (j > i + from.length) out.push({ text: text.slice(i + from.length, j), kind: 'plain' })
    out.push({ text: to, kind: 'to' })
    cursor = j + to.length
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), kind: 'plain' })
  return out
}

/** 게임 데이터 설명의 줄바꿈 표시(글자 그대로의 \n)를 줄로 나눈다. */
export const descLines = (text: string | null): string[] =>
  text ? text.split(/\\n|\n/).filter((line) => line.trim() !== '') : []

const PART_LABEL: Record<PatchSkill['parts'][number], string> = {
  name: '이름',
  desc: '설명',
  level: '레벨 설명',
  common: '공식'
}

export function changeLabel(skill: PatchSkill): string {
  if (skill.kind === 'added') return '추가'
  if (skill.kind === 'removed') return '삭제'
  if (skill.kind === null) return '데이터 변경 없음'
  return skill.parts.map((p) => PART_LABEL[p]).join(' · ') + ' 변경'
}
