import type { usePanelSplit } from '../../shared/ui/panel'

import type { useSkillCompare } from './skill-compare'
import { SkillCompareArea } from './SkillCompareArea'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'

/**
 * 표 오른쪽의 정보 보기(메인) + 비교 보기 패널. 스킬 묶음·5차·6차 스킬 화면이 함께 쓴다.
 * 비교가 없으면 한 칸, 접혀 있으면 메인 + 32px 세로 줄, 펼치면 같은 폭 두 칸이다.
 */
export function SkillInspectPanels({
  version,
  selection,
  close,
  compare,
  split,
  open,
  setOpen
}: {
  version: string
  selection: string
  close: () => void
  compare: ReturnType<typeof useSkillCompare>
  split: ReturnType<typeof usePanelSplit>
  open: Section[]
  setOpen: (open: Section[]) => void
}): React.JSX.Element {
  const comparing = compare.entry(selection)
  return (
    <div
      className="grid min-h-0 min-w-0"
      style={{
        gridTemplateColumns: !comparing
          ? 'minmax(0,1fr)'
          : comparing.collapsed
            ? 'minmax(0,1fr) 32px'
            : 'repeat(2,minmax(0,1fr))'
      }}
    >
      <SkillSourcePanel
        key={selection}
        version={version}
        skillId={selection}
        open={open}
        setOpen={setOpen}
        split={split}
        close={close}
      />
      <SkillCompareArea
        main={selection}
        version={version}
        compare={compare}
        open={open}
        setOpen={setOpen}
      />
    </div>
  )
}
