import { useEffect, useState } from 'react'

import type { SkillImageIdentity } from '../../../../shared/skill-images'

/** 버전별 skillID → 아이콘(data URL, 없으면 null). 코어 점검 표처럼 보이는 행만 그때그때 읽는다. */
const cache = new Map<string, Map<string, string | null>>()
const CHUNK = 100 // IPC skill-images:list 한 번의 한도

function cacheFor(version: string) {
  let known = cache.get(version)
  if (!known) cache.set(version, (known = new Map()))
  return known
}

/** identities(보이는 행)의 아이콘. 처음 보는 skillID만 100개씩 나눠 읽고 버전별로 기억한다. 못 읽으면 빈 칸. */
export function useSkillIcons(
  version: string,
  identities: SkillImageIdentity[]
): Record<string, string | null> {
  const [, setTick] = useState(0)
  const known = cacheFor(version)
  const missing = identities.filter((i) => !known.has(i.skillId))
  // 요청 대상을 문자열로: 배열은 렌더마다 새로 만들어져 effect 의존성으로 쓸 수 없다.
  const key = missing.map((i) => i.jobId + ':' + i.skillId).join(',')
  useEffect(() => {
    if (!version || !key) return
    let active = true
    const wanted = key.split(',').map((pair) => {
      const [jobId, skillId] = pair.split(':')
      return { jobId, skillId }
    })
    for (let at = 0; at < wanted.length; at += CHUNK) {
      const chunk = wanted.slice(at, at + CHUNK)
      void window.api.listSkillImages({ version, identities: chunk }).then(
        (result) => {
          const icons = new Map(result.map((r) => [r.skillId, r.icon]))
          for (const i of chunk) cacheFor(version).set(i.skillId, icons.get(i.skillId) ?? null)
          if (active) setTick((n) => n + 1)
        },
        () => undefined
      )
    }
    return () => {
      active = false
    }
  }, [version, key])
  return Object.fromEntries(identities.map((i) => [i.skillId, known.get(i.skillId) ?? null]))
}
