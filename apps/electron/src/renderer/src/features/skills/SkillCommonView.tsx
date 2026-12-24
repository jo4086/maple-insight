import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'

import { visibility } from './group-model'
import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillTable } from './SkillTable'
import { ZERO_SHARED } from './zero-stage'

const TABS = [
  ['all', '전체 공용'],
  ['fourth', '4차 공용'],
  ['fifth', '5차 공용'],
  ['sixth', '6차 공용']
] as const

/** 전체 공용 스킬이 든 jobID: 모험가 0차(000, 정령의 축복·여제의 축복 대표) */
const SHARED_JOB_IDS = ['000']
const noState = visibility({ groups: [], hidden: [], candidates: [] })

/**
 * 스킬 데이터 > 공용 스킬.
 * 전체 공용: 모든 직업이 같은 툴팁으로 가진 스킬(zero-stage의 ZERO_SHARED). 스킬 목록 0차에서는 이 행으로 가는 링크로 보인다.
 * 4차·5차·6차 공용은 아직 비어 있다.
 */
export function SkillCommonView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const current = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'all'
  const [skills, setSkills] = useState<SkillSummary[]>([])
  const [images, setImages] = useState<Record<string, SkillImageData>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    if (!version) return
    const ids = new Set(Object.values(ZERO_SHARED))
    void window.api.listSkillData({ version, jobIds: SHARED_JOB_IDS }).then(
      (result) => {
        if (!active) return
        const rows = result.filter((s) => ids.has(s.skillId))
        setSkills(rows)
        void window.api
          .listSkillImages({
            version,
            identities: rows.map(({ jobId, skillId }) => ({ jobId, skillId }))
          })
          .then(
            (list) => active && setImages(Object.fromEntries(list.map((i) => [i.skillId, i]))),
            () => undefined
          )
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [version])

  const selected = useMemo(
    () => skills.find((s) => s.skillId === params.get('skillId')) ?? skills[0] ?? null,
    [skills, params]
  )

  return (
    <WorkspacePage
      title="공용 스킬"
      tabs={
        <PageTabs
          name="공용 스킬 구분"
          tabs={TABS.map(([id, label]) => ({ id, label }))}
          active={current}
          onSelect={(id) => setParams(id === 'all' ? {} : { tab: id })}
        />
      }
    >
      {current === 'all' ? (
        <div className="grid grid-cols-[minmax(0,1fr)_310px] max-[1199px]:grid-cols-1">
          <section aria-label="전체 공용 스킬" className="min-w-0 p-4">
            <p className="m-0 pb-3 text-small text-app-muted">
              모든 직업이 같은 툴팁으로 가진 스킬입니다. 스킬 목록 0차에서는 이곳으로 가는 링크로
              보입니다.
            </p>
            {error && <p className="text-small text-app-danger">{error}</p>}
            <SkillTable
              state={noState}
              checked={[]}
              onCheck={() => undefined}
              skills={skills}
              hasFilteredSkills={skills.length > 0}
              selectedStage="all"
              selectedGroup={null}
              selectedSkillId={selected?.skillId}
              images={images}
              stageLabels={new Map(skills.map((s) => [s.skillId, '전체 공용']))}
              onSelectSkill={(skillId) => setParams({ skillId })}
            />
          </section>
          <SkillDetailPanel
            action={null}
            images={selected ? images[selected.skillId] : undefined}
            skill={selected}
            version={version}
          />
        </div>
      ) : null}
    </WorkspacePage>
  )
}
