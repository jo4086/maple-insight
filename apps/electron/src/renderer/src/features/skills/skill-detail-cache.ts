import { useEffect, useState } from 'react'

import type { SkillDetail } from '../../../../shared/skill-groups'
import { getErrorMessage } from '../../shared/lib/error-message'

const cache = new Map<string, Promise<SkillDetail>>()

/** 스킬 원본 상세(스킬 묶음 패널과 같은 skillGroupDetail). 버전·skillID별로 한 번만 읽는다. */
export function loadSkillDetail(version: string, skillId: string): Promise<SkillDetail> {
  const key = version + '|' + skillId
  let found = cache.get(key)
  if (!found) {
    found = window.api.skillGroupDetail({ version, skillId })
    found.catch(() => cache.delete(key))
    cache.set(key, found)
  }
  return found
}

/** 여러 스킬의 원본 상세 */
export function useSkillDetails(
  version: string,
  skillIds: readonly string[]
): { details: Record<string, SkillDetail>; error: string } {
  const [details, setDetails] = useState<Record<string, SkillDetail>>({})
  const [error, setError] = useState('')
  const key = skillIds.join(',')
  useEffect(() => {
    let active = true
    setDetails({})
    setError('')
    const ids = key.split(',').filter(Boolean)
    void Promise.all(
      ids.map((id) => loadSkillDetail(version, id).then((d) => [id, d] as const))
    ).then(
      (rows) => {
        if (active) setDetails(Object.fromEntries(rows))
      },
      (reason: unknown) => {
        if (active) setError(getErrorMessage(reason))
      }
    )
    return () => {
      active = false
    }
  }, [version, key])
  return { details, error }
}

/** 원본 설명의 글자 그대로 \n 을 줄바꿈으로 */
/**
 * 코어 상세의 짧은 설명(사용자 2026-12-24): 인게임 코어 툴팁처럼 첫 문장(첫 마침표)까지만. 숫자 소수점(1.8%)은 끊지 않는다.
 * 마침표가 없으면 첫 줄. 펼친 스킬 행의 상세에서는 전체 설명을 보인다.
 */
export function firstSentence(text: string): string {
  const flat = text.replace(/\\n/g, '\n').trim()
  const m = /^[\s\S]*?\.(?=\s|$)/.exec(flat)
  return (m ? m[0] : flat.split('\n')[0]).replace(/\s*\n\s*/g, ' ').trim()
}

export const descText = (text: string) => text.replace(/\\n/g, '\n')
