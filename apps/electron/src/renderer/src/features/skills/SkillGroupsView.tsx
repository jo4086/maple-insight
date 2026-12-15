import { Fragment, useState } from 'react'
import { useSearchParams } from 'react-router'

import {
  target,
  type Candidate,
  type GroupAction,
  type SkillGroup
} from '../../../../shared/skill-groups'

import { createAction, simpleCandidates } from './group-model'
import { useSkillGroups } from './useSkillGroups'

const labels = { copy: '복사본', same: '같은 공식', diff: '공식 여러 종' }
const input = 'h-9 rounded-md border border-app-border-strong bg-app-input px-3'
const bar = 'flex flex-wrap items-center gap-3 border-b border-app-border py-3'
function GroupEdit({
  group,
  apply
}: {
  group: SkillGroup
  apply: (action: GroupAction) => void
}): React.JSX.Element {
  const [name, setName] = useState(group.name)
  const [id, setId] = useState('')
  const ref = target(group)
  return (
    <>
      <div className={bar}>
        <input
          className={input}
          aria-label="묶음 이름"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          className="action-secondary"
          disabled={!name.trim() || name.trim() === group.name}
          onClick={() => apply({ changes: { update: [{ ...ref, name }] } })}
        >
          이름 고치기
        </button>
        <input
          className={input}
          aria-label="추가할 skillID"
          placeholder="skillID 입력"
          value={id}
          onChange={(e) => setId(e.target.value.trim())}
        />
        <button
          className="action-secondary"
          disabled={!/^\d+$/.test(id)}
          onClick={() =>
            apply({
              changes: {
                update: [{ ...ref, addMembers: [{ skillId: id, skillName: '', jobId: '' }] }]
              }
            })
          }
        >
          구성 넣기
        </button>
        {group.members.length === 2 && <span>구성이 2개이면 해체만 가능합니다.</span>}
      </div>
      {group.members.map((m) => (
        <div className={bar} key={m.skillId}>
          <span className="w-28 font-mono">{m.skillId}</span>
          {m.skillName} · jobID {m.jobId}
          <button
            className="action-secondary ml-auto"
            disabled={group.members.length <= 2}
            onClick={() => apply({ changes: { update: [{ ...ref, removeMembers: [m.skillId] }] } })}
          >
            빼기
          </button>
        </div>
      ))}
    </>
  )
}
function Details({ row }: { row: Candidate }): React.JSX.Element {
  return (
    <>
      {row.members.map((m) => (
        <div
          key={m.skillId}
          className="grid grid-cols-[120px_210px_130px_1fr] gap-3 border-b border-app-border py-2"
        >
          <span className="font-mono">{m.skillId}</span>
          <span>
            {m.jobId} · {m.jobName || '직업명 없음'}
          </span>
          <span>invisible {String(m.invisible)}</span>
          <span className="break-all">{m.formula || '공식 없음'}</span>
        </div>
      ))}
    </>
  )
}

export function SkillGroupsView({ version }: { version: string }): React.JSX.Element {
  const [params, setParams] = useSearchParams()
  const focus = params.get('group')
  const grouped = !!focus || params.get('view') === 'groups'
  const { data, busy, status, run } = useSkillGroups(version, !grouped)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [expanded, setExpanded] = useState<string[]>([])
  const matches = (row: Candidate | SkillGroup) =>
    row.name.toLowerCase().includes(query.trim().toLowerCase())
  const candidates = data?.candidates.filter((r) => matches(r) && (!kind || r.kind === kind)) ?? []
  const groups = data?.groups.filter((g) => matches(g) && (!focus || g.key === focus)) ?? []
  const rows = grouped ? groups : candidates
  const ids = new Set(selected)
  const picked = groups.filter((g) => ids.has(g.key))
  const choices = candidates.filter((r) => ids.has(r.name))
  const count = grouped ? picked.length : choices.length
  function apply(action: GroupAction) {
    setSelected([])
    void run(action)
  }
  function tab(groups: boolean) {
    setParams(groups ? { view: 'groups' } : {})
    setQuery('')
    setKind('')
    setExpanded([])
    setSelected([])
  }
  function toggle(items: string[], key: string) {
    return items.includes(key) ? items.filter((i) => i !== key) : [...items, key]
  }
  function changeVisibility(hidden: boolean) {
    const refs = picked.filter((g) => g.hidden !== hidden).map(target)
    apply({ changes: hidden ? { hideGroups: refs } : { showGroups: refs } })
  }
  return (
    <section className="px-7 py-5 text-small text-app-text">
      <div className={bar}>
        <h2 className="mr-4 text-[18px] font-bold">스킬 묶음</h2>
        {['후보', '묶음'].map((label, i) => (
          <button
            key={label}
            aria-pressed={grouped === !!i}
            className={grouped === !!i ? 'action-primary' : 'action-secondary'}
            onClick={() => tab(!!i)}
          >
            {label} {i ? data?.groups.length : !grouped && data?.candidates.length}
          </button>
        ))}
        <span className="ml-auto text-app-muted">{version || '버전을 선택하세요.'}</span>
      </div>
      {status}
      {data && (
        <fieldset disabled={busy} className="min-w-0">
          <div className={bar}>
            {focus && (
              <button className="action-secondary" onClick={() => tab(true)}>
                전체 묶음 보기
              </button>
            )}
            <input
              className={input}
              type="search"
              aria-label="이름 검색"
              placeholder="이름 검색"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setSelected([])
              }}
            />
            {!grouped && (
              <>
                <select
                  className={input}
                  aria-label="형태 필터"
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value)
                    setSelected([])
                  }}
                >
                  <option value="">모든 형태</option>
                  {Object.entries(labels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  className="action-secondary"
                  onClick={() => {
                    setKind('')
                    setQuery('')
                    setSelected(simpleCandidates(data.candidates))
                  }}
                >
                  복사본 · 같은 공식 전체 선택
                </button>
              </>
            )}
            <span className="ml-auto text-app-muted">{rows.length}개</span>
          </div>
          {!!count && (
            <div className={bar + ' sticky top-0 z-10 bg-app-accent-bg px-3'}>
              <strong>{count}개 선택</strong>
              {grouped ? (
                <>
                  <button className="action-secondary" onClick={() => changeVisibility(true)}>
                    숨기기
                  </button>
                  <button className="action-secondary" onClick={() => changeVisibility(false)}>
                    보이기
                  </button>
                  <button
                    className="action-secondary"
                    onClick={() => {
                      if (window.confirm(count + '개 묶음을 해체할까요?'))
                        apply({ changes: { delete: picked.map(target) } })
                    }}
                  >
                    해체
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="action-primary"
                    onClick={() => apply(createAction(choices, false))}
                  >
                    묶기
                  </button>
                  <button
                    className="action-secondary"
                    onClick={() => apply(createAction(choices, true))}
                  >
                    묶고 숨기기
                  </button>
                </>
              )}
              <button className="action-secondary" onClick={() => setSelected([])}>
                선택 해제
              </button>
            </div>
          )}
          <table className="w-full table-fixed text-left [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-3">
            <thead className="bg-app-surface-2 text-app-muted">
              <tr>
                <th className="w-12">
                  <input
                    type="checkbox"
                    aria-label="검색 결과 전체 선택"
                    checked={!!rows.length && count === rows.length}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked ? rows.map((r) => ('key' in r ? r.key : r.name)) : []
                      )
                    }
                  />
                </th>
                <th className="w-1/3">{grouped ? '이름' : '스킬 이름'}</th>
                {(grouped
                  ? ['구성 수', '숨김', '수정일']
                  : ['형태', 'jobID 수', 'invisible 비율']
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>skillID</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const id = 'key' in row ? row.key : row.name
                const open = focus === id ? !expanded.includes(id) : expanded.includes(id)
                return (
                  <Fragment key={id}>
                    <tr
                      className={
                        'border-b border-app-border ' +
                        (ids.has(id) ? 'bg-app-accent-bg' : 'hover:bg-app-surface-hover')
                      }
                    >
                      <td>
                        <input
                          type="checkbox"
                          aria-label={row.name + ' 선택'}
                          checked={ids.has(id)}
                          onChange={() => setSelected(toggle(selected, id))}
                        />
                      </td>
                      <td className="font-semibold">{row.name}</td>
                      {'key' in row ? (
                        <>
                          <td>{row.members.length}</td>
                          <td>{row.hidden ? '숨김' : '표시'}</td>
                          <td>{new Date(row.updatedAt).toLocaleDateString('ko-KR')}</td>
                        </>
                      ) : (
                        <>
                          <td>
                            {row.kind === 'diff'
                              ? '공식 ' + row.formulaCount + '종'
                              : labels[row.kind]}
                          </td>
                          <td>{row.jobCount}</td>
                          <td>
                            {Math.round((100 * row.invisibleCount) / row.members.length)}% (
                            {row.invisibleCount}/{row.members.length})
                          </td>
                        </>
                      )}
                      <td>
                        <button
                          className="text-app-accent"
                          aria-expanded={open}
                          onClick={() => setExpanded(toggle(expanded, id))}
                        >
                          {open ? '접기' : '펼치기'} · {row.members.length}
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-app-surface-2">
                        <td colSpan={6}>
                          {'key' in row ? (
                            <GroupEdit key={row.revision} group={row} apply={apply} />
                          ) : (
                            <Details row={row} />
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          {!rows.length && (
            <p className="py-10 text-center text-app-muted">
              표시할 {grouped ? '묶음이' : '후보가'} 없습니다.
            </p>
          )}
        </fieldset>
      )}
    </section>
  )
}
