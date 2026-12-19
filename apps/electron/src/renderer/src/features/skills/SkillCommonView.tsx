import { useSearchParams } from 'react-router'

import { PageTabs, WorkspacePage } from '../../shared/ui/page'

const TABS = [
  ['all', '전체 공용'],
  ['fourth', '4차 공용'],
  ['fifth', '5차 공용'],
  ['sixth', '6차 공용']
] as const

/** 스킬 데이터 > 공용 스킬. 테스트용 틀: 위 탭만 두고 내용은 아직 없다. */
export function SkillCommonView(): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const current = TABS.find(([id]) => id === params.get('tab'))?.[0] ?? 'all'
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
      {null}
    </WorkspacePage>
  )
}
