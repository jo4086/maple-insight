import { useContext } from 'react'

import { BufferTabs, CollapsedStrip } from '../../shared/ui/panel'

import type { SkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'

/**
 * 「비교 N」·「비교 보기」·「정보 보기」 한 벌. 정보 보기는 메인 패널을 바꾸고,
 * 비교 보기는 지금 메인에 딸린 비교 탭을 더한다(메인이 없으면 메인으로 연다).
 */
export function InspectButtons({ skillId }: { skillId: string }): React.JSX.Element {
  const ctx = useContext(SkillInspectContext)
  if (!ctx) throw new Error('InspectButtons needs SkillInspectContext')
  const { selection, inspect, compare } = ctx
  const count = compare.entry(skillId)?.tabs.length ?? 0
  const current = compare.entry(selection)
  const inTabs = !!current?.tabs.includes(skillId)
  const shown = inTabs && !current!.collapsed && current!.active === skillId
  const button =
    'whitespace-nowrap px-3 py-1.5 hover:bg-app-surface-hover aria-pressed:bg-app-accent aria-pressed:text-app-accent-contrast'
  return (
    <span className="mr-2 flex items-center justify-end gap-1 justify-self-end">
      {count > 0 && (
        <span
          data-compare-count
          className="text-caption text-app-muted"
          title="이 스킬에 열어 둔 비교 탭"
        >
          비교 {count}
        </span>
      )}
      <button
        data-compare
        disabled={selection === skillId}
        // 현재 메인의 비교 목록에 있으면 접혀 있어도 강조한다. 지금 보이는 탭은 진하게, 나머지는 옅게.
        aria-pressed={inTabs}
        data-compare-shown={shown || undefined}
        className={
          'whitespace-nowrap px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 ' +
          (shown
            ? 'bg-app-accent text-app-accent-contrast'
            : inTabs
              ? 'bg-app-accent-bg text-app-accent hover:bg-app-surface-hover'
              : 'hover:bg-app-surface-hover')
        }
        title={selection ? selection + '과 나란히 보기' : '정보 보기로 엽니다'}
        onClick={() => (selection ? compare.add(selection, skillId) : inspect(skillId))}
      >
        비교 보기
      </button>
      <button
        data-inspect
        aria-pressed={selection === skillId}
        className={button}
        onClick={() => inspect(skillId)}
      >
        정보 보기
      </button>
    </span>
  )
}

/** 메인 패널 옆 비교 영역: 탭 줄(넘치면 ◀ ▶와 +N), 접기, 선택 탭의 원본 패널. */
export function SkillCompareArea({
  main,
  version,
  compare,
  open,
  setOpen
}: {
  main: string
  version: string
  compare: SkillCompare
  open: Section[]
  setOpen: (open: Section[]) => void
}): React.JSX.Element | null {
  const entry = compare.entry(main)
  if (!entry) return null
  if (entry.collapsed)
    return (
      <CollapsedStrip
        data-compare-expand
        aria-label={'비교 ' + entry.tabs.length + '개 펼치기'}
        label="비교"
        count={entry.tabs.length}
        onExpand={() => compare.collapse(main, false)}
      />
    )
  return (
    <div data-compare-area className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)]">
      <BufferTabs
        name="비교 탭"
        className="border-l"
        mono
        tabs={entry.tabs.map((id) => ({ id, label: id }))}
        active={entry.active}
        onActivate={(id) => compare.activate(main, id)}
        onClose={(id) => compare.close(main, id)}
        actions={
          <button
            data-compare-collapse
            className="panel-bar-action"
            onClick={() => compare.collapse(main, true)}
          >
            접기
          </button>
        }
      />
      <SkillSourcePanel
        key={entry.active}
        label="비교 스킬 원본"
        version={version}
        skillId={entry.active}
        open={open}
        setOpen={setOpen}
      />
    </div>
  )
}
