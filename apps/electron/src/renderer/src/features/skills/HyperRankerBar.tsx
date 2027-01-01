import { useEffect, useState } from 'react'

import type { JobGroup } from '../../../../shared/job-data'
import type { SkillSummary } from '../../../../shared/skill-data'
import {
  nameKey,
  rankingClassOf,
  topSkills,
  type HyperSummary
} from '../../../../shared/hyper-rankers'
import { getErrorMessage } from '../../shared/lib/error-message'

import { hasHyperPicks } from './hyper-picks'

const BATCH = 20

/**
 * 하이퍼 탭 위 랭커 집계 줄(사용자 요청 2027-01-01). 넥슨 Open API 랭킹 상위 캐릭터의 하이퍼 패시브 투자를 모아
 * 「n명 중 m명」으로 보이고, 상위 5개를 투자 선택으로 넣는다.
 */
export function HyperRankerBar({
  group,
  allGroups,
  hypers,
  onSummary,
  onApply
}: {
  group: JobGroup
  /** 전 직업 집계 대상(직업 목록 전체) */
  allGroups: JobGroup[]
  /** 이 직업의 하이퍼 패시브(hyper 1) */
  hypers: SkillSummary[]
  onSummary: (summary: HyperSummary | null) => void
  onApply: (skillIds: string[]) => void
}) {
  const className = rankingClassOf(group.representativeName)
  const [summary, setSummary] = useState<HyperSummary | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!className) return
    let active = true
    void window.api.hyperRankers.summary(className).then(
      (result) => {
        if (!active) return
        setSummary(result)
        onSummary(result)
      },
      () => onSummary(null)
    )
    return () => {
      active = false
    }
  }, [className, onSummary])
  const topIds = (result: HyperSummary) => {
    const ids = new Map(hypers.map((s) => [nameKey(s.skillName), s.skillId]))
    return topSkills(result).flatMap((name) => ids.get(nameKey(name)) ?? [])
  }
  async function collect() {
    if (!className) return
    setBusy(true)
    const stop = window.api.hyperRankers.onProgress(setMessage)
    try {
      const result = await window.api.hyperRankers.collect(className, BATCH)
      setSummary(result)
      onSummary(result)
      setMessage(result.message)
      // 한 번도 고르지 않은 직업은 집계 상위 5개를 바로 넣는다.
      if (result.total && !hasHyperPicks(group.classKey)) onApply(topIds(result))
    } catch (error) {
      setMessage(getErrorMessage(error))
    } finally {
      stop()
      setBusy(false)
    }
  }
  async function collectAll() {
    const classes = [
      ...new Set(allGroups.flatMap((g) => rankingClassOf(g.representativeName) ?? []))
    ]
    if (
      !classes.length ||
      !window.confirm(
        `${classes.length}직업의 랭커를 직업마다 ${BATCH}명씩 더 집계합니다(약 ${classes.length * (BATCH * 2 + 1)}번 호출). 진행할까요?`
      )
    )
      return
    setBusy(true)
    const stop = window.api.hyperRankers.onProgress(setMessage)
    try {
      const result = await window.api.hyperRankers.collectAll(classes, BATCH)
      setMessage(result.message)
      if (className) {
        const next = await window.api.hyperRankers.summary(className)
        setSummary(next)
        onSummary(next)
        if (next.total && !hasHyperPicks(group.classKey)) onApply(topIds(next))
      }
    } catch (error) {
      setMessage(getErrorMessage(error))
    } finally {
      stop()
      setBusy(false)
    }
  }
  if (!className)
    return <p className="text-caption text-app-muted">이 직업은 랭킹 직업 값을 찾지 못했습니다.</p>
  return (
    <div className="flex flex-wrap items-center gap-2 border border-app-border px-3 py-2 text-small">
      <strong>랭커 하이퍼 패시브</strong>
      <span className="text-app-muted">
        {className} · {summary?.total ?? 0}명 집계
      </span>
      <button
        type="button"
        className="action-secondary h-8 py-0"
        disabled={busy}
        onClick={() => void collect()}
      >
        랭커 {BATCH}명 더 집계
      </button>
      <button
        type="button"
        className="action-secondary h-8 py-0"
        disabled={busy || !summary?.total}
        onClick={() => summary && onApply(topIds(summary))}
      >
        상위 5개로 투자
      </button>
      <button
        type="button"
        className="action-secondary h-8 py-0"
        disabled={busy}
        onClick={() => void collectAll()}
      >
        전 직업 {BATCH}명씩 집계
      </button>
      <span role="status" className="text-caption text-app-muted">
        {message}
      </span>
    </div>
  )
}
