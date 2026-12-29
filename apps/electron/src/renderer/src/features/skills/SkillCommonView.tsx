import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'

import type { SkillSummary } from '../../../../shared/skill-data'
import type { SkillImageData } from '../../../../shared/skill-images'
import { PageTabs, WorkspacePage } from '../../shared/ui/page'
import { panelColumns, usePanelSplit } from '../../shared/ui/panel'

import { visibility } from './group-model'
import { SkillDetailPanel } from './SkillDetailPanel'
import { SkillTable } from './SkillTable'
import { FIFTH_SHARED, FIFTH_SHARED_JOB_ID, FIFTH_SHARED_TAB_ONLY, ZERO_SHARED } from './zero-stage'

const TABS = [
  ['all', '전체 공용'],
  ['fourth', '4차 공용'],
  ['fifth', '5차 공용'],
  ['sixth', '6차 공용']
] as const

/** 탭마다 읽을 jobID와 고를 행. 전체 공용: 모험가 0차(000, 정령의 축복·여제의 축복 대표). 5차 공용: 40000 */
const SOURCES: Partial<
  Record<
    (typeof TABS)[number][0],
    { jobIds: string[]; pick: (s: SkillSummary) => boolean; note: string }
  >
> = {
  all: {
    jobIds: ['000'],
    pick: (s) => Object.values(ZERO_SHARED).includes(s.skillId),
    note: '모든 직업이 같은 툴팁으로 가진 스킬입니다. 스킬 목록 0차에서는 이곳으로 가는 링크로 보입니다.'
  },
  fifth: {
    jobIds: [FIFTH_SHARED_JOB_ID],
    pick: (s) =>
      !s.invisible &&
      (FIFTH_SHARED.has(s.skillName.trim()) || FIFTH_SHARED_TAB_ONLY.includes(s.skillName.trim())),
    note: '5차 모든 직업 공용 코어입니다. 스킬 목록 5차 공용 코어에서는 이곳으로 가는 링크로 보입니다. 스파이더 인 미러 · 크레스트 오브 더 솔라는 맨 아래에 함께 보이지만 공격 계수가 직업마다 달라 스킬 목록에서는 직업 행으로 둡니다(패시브 공격력 · 마력은 같음). 에르다 샤워도 직업 행으로 둡니다.'
  }
}
const noState = visibility({ groups: [], hidden: [], candidates: [] })

/**
 * 스킬 데이터 > 공용 스킬.
 * 전체 공용: 모든 직업이 같은 툴팁으로 가진 스킬(zero-stage의 ZERO_SHARED). 스킬 목록 0차에서는 이 행으로 가는 링크로 보인다.
 * 5차 공용: jobID 40000에서 모든 직업이 같은 계수로 쓰는 코어(zero-stage의 FIFTH_SHARED).
 * 4차·6차 공용은 아직 비어 있다.
 */
export function SkillCommonView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const current = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'all'
  const [skills, setSkills] = useState<SkillSummary[]>([])
  const [images, setImages] = useState<Record<string, SkillImageData>>({})
  const [error, setError] = useState('')
  const split = usePanelSplit('single', {
    storageKey: 'maple-insight-skill-common-panel-width',
    defaultWidth: 310
  })

  useEffect(() => {
    let active = true
    const source = SOURCES[current]
    setSkills([])
    setImages({})
    if (!version || !source) return
    void window.api.listSkillData({ version, jobIds: source.jobIds }).then(
      (result) => {
        if (!active) return
        // 같은 이름은 첫 행만(5차 공용의 invisible 사본 제외)
        const seen = new Set<string>()
        const rows = result.filter((s) => {
          const name = s.skillName.trim()
          if (!source.pick(s) || seen.has(name)) return false
          seen.add(name)
          return true
        })
        // 5차 공용은 스킬 목록 공용 코어와 같은 순서(FIFTH_SHARED 순서)
        const order = [...FIFTH_SHARED, ...FIFTH_SHARED_TAB_ONLY]
        if (current === 'fifth')
          rows.sort((x, y) => order.indexOf(x.skillName.trim()) - order.indexOf(y.skillName.trim()))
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
  }, [version, current])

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
      {SOURCES[current] ? (
        <div
          ref={split.gridRef}
          className="grid"
          style={{ gridTemplateColumns: panelColumns(split.width, 'single') }}
        >
          <section
            aria-label={TABS.find(([id]) => id === current)?.[1] + ' 스킬'}
            className="min-w-0 p-4"
          >
            <p className="m-0 pb-3 text-small text-app-muted">{SOURCES[current]?.note}</p>
            {error && <p className="text-small text-app-danger">{error}</p>}
            <SkillTable
              version={version}
              state={noState}
              checked={[]}
              onCheck={() => undefined}
              skills={skills}
              hasFilteredSkills={skills.length > 0}
              selectedStage="all"
              selectedGroup={null}
              selectedSkillId={selected?.skillId}
              images={images}
              stageLabels={
                new Map(skills.map((s) => [s.skillId, TABS.find(([id]) => id === current)![1]]))
              }
              onSelectSkill={(skillId) =>
                setParams(current === 'all' ? { skillId } : { tab: current, skillId })
              }
            />
          </section>
          <SkillDetailPanel
            action={null}
            images={selected ? images[selected.skillId] : undefined}
            skill={selected}
            split={split}
            version={version}
          />
        </div>
      ) : null}
    </WorkspacePage>
  )
}
