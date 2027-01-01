import { useState } from 'react'

import { PageTabs } from '../../shared/ui/page'

import { EpicDungeonTable } from './EpicDungeonTable'
import { LevelExpTable } from './LevelExpTable'
import { MonsterParkTable } from './MonsterParkTable'

const tabs = [
  { id: 'epic-dungeon', label: '에픽 던전 경험치' },
  { id: 'monster-park', label: '몬스터파크' },
  { id: 'level-exp', label: '레벨별 필요 경험치' }
] as const
type Tab = (typeof tabs)[number]['id']
// 다른 화면에 다녀와도 보던 탭을 되살린다(모듈 메모리).
let lastTab: Tab = 'epic-dungeon'

/** 데이터 표: 게임 수치 표를 탭으로 모은다(사용자 요청 2027-01-01). 계산은 @maple/simulator. */
export function DataTablesView(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>(lastTab)
  return (
    <div className="grid gap-4">
      <PageTabs
        name="데이터 표"
        size="sm"
        active={tab}
        tabs={[...tabs]}
        onSelect={(id) => {
          lastTab = id as Tab
          setTab(lastTab)
        }}
      />
      {tab === 'epic-dungeon' && <EpicDungeonTable />}
      {tab === 'monster-park' && <MonsterParkTable />}
      {tab === 'level-exp' && <LevelExpTable />}
    </div>
  )
}
