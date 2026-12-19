import { useSearchParams } from 'react-router'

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
    <section className="relative flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
      <div className="flex items-end gap-1 border-b border-app-border-strong pt-2">
        <h2 className="mr-6 self-center pb-2 text-[18px] font-bold">공용 스킬</h2>
        <div role="tablist" aria-label="공용 스킬 구분" className="flex items-end gap-1">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={id === current}
              className="-mb-px h-9 w-28 shrink-0 rounded-t-md border border-app-border-strong bg-app-surface-2 text-app-muted hover:text-app-text aria-selected:h-10 aria-selected:border-t-2 aria-selected:border-t-app-accent aria-selected:border-b-app-bg aria-selected:bg-app-bg aria-selected:font-bold aria-selected:text-app-accent"
              onClick={() => setParams(id === 'all' ? {} : { tab: id })}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
