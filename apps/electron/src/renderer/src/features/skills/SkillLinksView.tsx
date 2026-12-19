import { useEffect, useState } from 'react'

import type { LinkSkill } from '../../../../shared/skill-groups'

import { LinkSkillTable } from './LinkSkillTable'
import { panelColumns, usePanelSplit } from './panel-split'
import { useSkillCompare } from './skill-compare'
import { SkillInspectContext } from './skill-inspect'
import { SkillCompareArea } from './SkillCompareArea'
import type { SkillSourceSection as Section } from './source/skill-markup'
import { SkillSourcePanel } from './source/SkillSourcePanel'

/** 스킬 데이터 > 링크 스킬. 등록된 모든 링크 스킬을 보여 준다(스킬 묶음의 링크 탭과 같은 표). */
export function SkillLinksView({ version }: { version: string }): React.JSX.Element {
  const [links, setLinks] = useState<LinkSkill[]>()
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [selection, inspect] = useState<string>()
  const compare = useSkillCompare()
  const comparing = compare.entry(selection)
  const layout = !comparing ? 'single' : comparing.collapsed ? 'collapsed' : 'expanded'
  const split = usePanelSplit(layout)
  const [openSections, setOpenSections] = useState<Section[]>([])
  useEffect(() => {
    let active = true
    void window.api.listLinkSkills().then(
      (value) => active && setLinks(value),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      active = false
    }
  }, [])
  const q = query.trim().toLowerCase()
  const shown =
    links?.filter((l) =>
      [l.name, l.job, l.jobGroup, ...l.members.map((m) => m.skillId)].some((v) =>
        v.toLowerCase().includes(q)
      )
    ) ?? []
  return (
    <SkillInspectContext.Provider value={{ selection, inspect, compare }}>
      <section className="relative flex h-[calc(100vh-65px)] flex-col overflow-hidden px-7 py-5 text-small text-app-text">
        <div className="flex items-end gap-1 border-b border-app-border-strong pt-2">
          <h2 className="mr-6 self-center pb-2 text-[18px] font-bold">링크 스킬</h2>
          <span className="ml-auto self-center pb-2 text-app-muted">
            {version || '버전을 선택하세요.'}
          </span>
        </div>
        {error && <p className="py-3 text-app-danger">{error}</p>}
        <div className="flex items-center gap-3 py-4">
          <input
            type="search"
            aria-label="검색"
            placeholder="이름 · 직업 · skillID 검색"
            className="h-9 w-64 rounded-md border border-app-border-strong bg-app-input px-3"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="text-app-muted">{links ? shown.length + '개' : '불러오는 중…'}</span>
          <span className="text-app-muted">
            본인용: 보유 직업 0차 jobID(접속 시 적용) · 링크용: 80만번대 jobID(넘겨받을 때 적용)
          </span>
        </div>
        <div
          ref={split.gridRef}
          className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)]"
          style={{
            gridTemplateColumns: !selection ? 'minmax(0,1fr)' : panelColumns(split.width, layout)
          }}
        >
          <div className="overflow-auto [scrollbar-gutter:stable]">
            <LinkSkillTable links={shown} />
          </div>
          {selection && (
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
                open={openSections}
                setOpen={setOpenSections}
                split={split}
                close={() => inspect(undefined)}
              />
              <SkillCompareArea
                main={selection}
                version={version}
                compare={compare}
                open={openSections}
                setOpen={setOpenSections}
              />
            </div>
          )}
        </div>
      </section>
    </SkillInspectContext.Provider>
  )
}
