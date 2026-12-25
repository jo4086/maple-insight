import { ChevronDown, ChevronRight } from 'lucide-react'
import { Fragment, useState } from 'react'

import { PageTabs, WorkspacePage } from '../../shared/ui/page'

/**
 * 비교 2단계 시안(테스트 페이지, 2026-12-25 사용자 요청). 실제 데이터가 아니라 고정 예시다.
 * - 현재: ms_skillCommon 한 줄(skillID × 항목)마다 상자 하나(지금 비교 화면의 ModifyCard 모양)
 * - 변경 후: 같은 skillID를 한 묶음 행으로 모으고, 펼치면 바뀐 항목 · 바뀌지 않은 항목(접힘)
 */

const BASE = '1.2.421'
const NEXT = '1.2.422'

type Kind = 'modify' | 'add' | 'delete'
type Item = { name: string; before?: string; after?: string; kind?: Kind }
type Skill = { skillId: string; name: string; job: string; items: Item[] }

const skills: Skill[] = [
  {
    skillId: '14121004',
    name: '쉐도우 스티치',
    job: '나이트워커 · 4차',
    items: [
      { name: 'damage', before: '310', after: '340', kind: 'modify' },
      { name: 'attackCount', before: '6', after: '7', kind: 'modify' },
      { name: 'mpCon', before: '40', after: '45', kind: 'modify' },
      { name: 'mobCount', before: '8', after: '8' },
      { name: 'time', before: '10', after: '10' },
      { name: 'cooltime', before: '0', after: '0' },
      { name: 'prop', before: '100', after: '100' },
      { name: 'range', before: '350', after: '350' }
    ]
  },
  {
    skillId: '21141014',
    name: '아드레날린 맥시멈 VI',
    job: '아란 · 6차',
    items: [
      { name: 'damage', before: '600', after: '650', kind: 'modify' },
      { name: 'mobCount', before: '12', after: '12' },
      { name: 'attackCount', before: '10', after: '10' },
      { name: 'cooltime', before: '120', after: '120' }
    ]
  },
  {
    skillId: '5141006',
    name: '씨 서펜트 인레이지 VI',
    job: '바이퍼 · 6차',
    items: [
      { name: 'u', after: '10', kind: 'add' },
      { name: 'x', before: '3', kind: 'delete' },
      { name: 'damage', before: '420', after: '420' },
      { name: 'attackCount', before: '5', after: '5' }
    ]
  }
]

/** 지금 비교 결과의 순서: 파일 줄 순서라 같은 스킬의 항목이 흩어진다. */
const flatOrder: [number, string][] = [
  [0, 'damage'],
  [1, 'damage'],
  [0, 'attackCount'],
  [2, 'u'],
  [0, 'mpCon'],
  [2, 'x']
]

const kindLabel: Record<Kind, string> = { modify: '수정', add: '추가', delete: '삭제' }
const kindText: Record<Kind, string> = {
  modify: 'text-app-warning',
  add: 'text-app-accent',
  delete: 'text-app-danger'
}
const kindBorder: Record<Kind, string> = {
  modify: 'border-app-warning-border',
  add: 'border-app-accent-border',
  delete: 'border-app-danger-border'
}

/** 지금 화면의 JSON 상자 한 칸(바뀐 값은 강조) */
function JsonBox({ skill, item, value }: { skill: Skill; item: Item; value?: string }) {
  return (
    <pre className="min-w-0 rounded-app border border-app-border bg-app-surface p-3 font-mono text-caption whitespace-pre-wrap text-app-text">
      {'{\n'}
      {'  "skillID": "'}
      {skill.skillId}
      {'",'}
      <span className="ml-2 font-sans text-app-accent">
        {skill.name} · {skill.job.split(' · ')[0]}
      </span>
      {'\n  "commonName": "'}
      {item.name}
      {'",\n  "value": '}
      {value === undefined ? (
        <span className="text-app-muted">없음</span>
      ) : (
        <mark className="rounded-app bg-app-warning-bg px-0.5 text-app-warning">{`"${value}"`}</mark>
      )}
      {'\n}'}
    </pre>
  )
}

function CurrentView() {
  return (
    <div className="grid gap-3 py-4">
      <p className="m-0 text-small text-app-muted">
        ms_skillCommon 결과 {flatOrder.length}건. 한 줄(skillID × 항목)마다 상자 하나라, 쉐도우
        스티치의 바뀐 항목 3개가 1 · 3 · 5번째로 흩어져 있습니다.
      </p>
      {flatOrder.map(([at, name]) => {
        const skill = skills[at]
        const item = skill.items.find((i) => i.name === name)!
        const kind = item.kind!
        return (
          <article
            className={`min-w-0 rounded-app border bg-app-input p-3 ${kindBorder[kind]}`}
            key={skill.skillId + name}
          >
            <div className="grid grid-cols-2 gap-3">
              {[BASE, NEXT].map((version, i) => (
                <div className="grid gap-1" key={version}>
                  <span className="flex justify-between px-1 font-mono text-caption text-app-muted">
                    {version}
                    {i === 1 && <span className={kindText[kind]}>{kindLabel[kind]}</span>}
                  </span>
                  <JsonBox item={item} skill={skill} value={i === 0 ? item.before : item.after} />
                </div>
              ))}
            </div>
          </article>
        )
      })}
    </div>
  )
}

function GroupedView() {
  const [open, setOpen] = useState<Set<string>>(new Set([skills[0].skillId]))
  const [same, setSame] = useState<Set<string>>(new Set())
  const flip = (set: Set<string>, id: string) => {
    const next = new Set(set)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  }
  const changedCount = skills.reduce((n, s) => n + s.items.filter((i) => i.kind).length, 0)
  return (
    <div className="py-4">
      <p className="m-0 pb-3 text-small text-app-muted">
        ms_skillCommon 결과: 스킬 {skills.length}개 · 항목 {changedCount}개. 같은 skillID를 한 묶음
        행으로 모읍니다.
      </p>
      <table className="data-table">
        <thead>
          <tr>
            <th className="w-10" />
            <th className="w-28">skillID</th>
            <th>스킬 · 항목</th>
            <th className="w-32">{BASE}</th>
            <th className="w-32">{NEXT}</th>
            <th className="w-40">변경</th>
          </tr>
        </thead>
        <tbody>
          {skills.map((skill) => {
            const changed = skill.items.filter((i) => i.kind)
            const unchanged = skill.items.filter((i) => !i.kind)
            const isOpen = open.has(skill.skillId)
            const counts = (['modify', 'add', 'delete'] as Kind[])
              .map((k) => [k, changed.filter((i) => i.kind === k).length] as const)
              .filter(([, n]) => n)
            return (
              <Fragment key={skill.skillId}>
                <tr
                  className="skill-row cursor-pointer"
                  data-tone="core"
                  onClick={() => setOpen(flip(open, skill.skillId))}
                >
                  <td className="text-app-muted">
                    {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </td>
                  <td className="font-mono">{skill.skillId}</td>
                  <td>
                    <span className="font-semibold">{skill.name}</span>
                    <span className="ml-2 text-caption text-app-muted">{skill.job}</span>
                  </td>
                  <td className="text-app-muted">—</td>
                  <td className="text-app-muted">—</td>
                  <td>
                    {counts.map(([k, n]) => (
                      <span className={`mr-3 text-caption ${kindText[k]}`} key={k}>
                        {kindLabel[k]} {n}
                      </span>
                    ))}
                  </td>
                </tr>
                {isOpen &&
                  changed.map((item) => (
                    <tr className="skill-row" data-in-core="mid" key={item.name}>
                      <td />
                      <td />
                      <td className="pl-7 font-mono">{item.name}</td>
                      <td className="font-mono">{item.before ?? '—'}</td>
                      <td
                        className={`font-mono ${item.kind === 'modify' ? 'font-semibold text-app-warning' : ''}`}
                      >
                        {item.after ?? '—'}
                      </td>
                      <td className={`text-caption ${kindText[item.kind!]}`}>
                        {kindLabel[item.kind!]}
                      </td>
                    </tr>
                  ))}
                {isOpen &&
                  same.has(skill.skillId) &&
                  unchanged.map((item) => (
                    <tr className="skill-row text-app-muted" data-in-core="mid" key={item.name}>
                      <td />
                      <td />
                      <td className="pl-7 font-mono">{item.name}</td>
                      <td className="font-mono">{item.before}</td>
                      <td className="font-mono">{item.after}</td>
                      <td className="text-caption">변경 없음</td>
                    </tr>
                  ))}
                {isOpen && unchanged.length > 0 && (
                  <tr className="skill-row" data-in-core="last">
                    <td />
                    <td />
                    <td className="pl-7" colSpan={4}>
                      <button
                        className="text-caption text-app-muted hover:text-app-text"
                        type="button"
                        onClick={() => setSame(flip(same, skill.skillId))}
                      >
                        {same.has(skill.skillId)
                          ? '바뀌지 않은 항목 접기'
                          : `▸ 바뀌지 않은 항목 ${unchanged.length}개 펼치기`}
                      </button>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function CompareGroupingMock(): React.JSX.Element {
  const [tab, setTab] = useState('current')
  return (
    <WorkspacePage
      meta={`예시 데이터 · ${BASE} → ${NEXT}`}
      tabs={
        <PageTabs
          active={tab}
          name="비교 시안"
          tabs={[
            { id: 'current', label: '현재' },
            { id: 'grouped', label: '변경 후' }
          ]}
          onSelect={setTab}
        />
      }
      title="비교 시안"
    >
      <div className="min-h-0 overflow-auto">
        {tab === 'current' ? <CurrentView /> : <GroupedView />}
      </div>
    </WorkspacePage>
  )
}
