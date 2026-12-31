import { useEffect, useMemo, useRef, useState } from 'react'

import {
  jobBits,
  matchesJobs,
  setFamilies,
  type Group
} from '../../../../../shared/equipment-browser'
import { useWorkspace } from '../../../app/WorkspaceContext'
import { SlideToggle } from '../../../shared/ui/SlideToggle'
import { PageTabs } from '../../../shared/ui/page'
import { Select } from '../../../shared/ui/select'

import { EquipmentTable } from './EquipmentTable'
import {
  restore,
  save,
  addRecent,
  filterOptions,
  indexRows,
  searchRows,
  type Filters,
  type Row
} from './filters'
import { useIcons } from './useIcons'

import './EquipmentBrowser.css'

let remembered: Filters = {
  group: '무기',
  section: '한손무기',
  main: true,
  families: setFamilies.map(([name]) => name),
  jobs: jobBits.map(([name]) => name),
  showHidden: false,
  kind: '',
  query: '',
  levelOrder: 'asc'
}

export function EquipmentBrowser() {
  const {
    version: { currentVersion }
  } = useWorkspace()
  return <Browser key={currentVersion} version={currentVersion} />
}

function Browser({ version }: { version: string }) {
  const [data, setData] = useState<{ rows: Row[]; sets: Record<number, string> } | null>()
  const [failed, setFailed] = useState(false)
  const [filters, setFilters] = useState(() => remembered)
  const { group, section, main, families, jobs, showHidden, kind, query } = filters
  const [open, setOpen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [hidden, setHidden] = useState(
    () => new Set(restore('hidden').filter((x): x is number => typeof x === 'number'))
  )
  const [recent, setRecent] = useState(() =>
    restore('recent')
      .filter((x): x is string => typeof x === 'string')
      .slice(0, 20)
  )
  const [cursor, setCursor] = useState(-1)
  const [selection, select] = useState(new Set<number>())
  const [jump, setJump] = useState<{ id: number } | null>(null)
  function historyUpdate(list: string[]) {
    save('recent', list)
    setRecent(list)
  }
  function confirmSearch(term: string, row?: Row) {
    historyUpdate(addRecent(recent, term))
    change({ query: term })
    setOpen(false)
    input.current?.blur()
    if (row) {
      select(new Set([row.id]))
      setJump({ id: row.id })
    }
  }
  function change(values: Partial<Filters>) {
    select(new Set())
    setJump(null)
    setCursor(-1)
    remembered = { ...filters, ...values }
    setFilters(remembered)
  }
  useEffect(() => {
    let active = true
    async function load() {
      const rows = await window.api.listEquipment(version)
      if (!active) return
      if (!rows) {
        setData(null)
        return
      }
      const sets = await window.api.equipmentSetNames(version)
      if (active) setData({ rows: indexRows(rows, sets), sets })
    }
    void load().catch(() => {
      if (active) setFailed(true)
    })
    return () => {
      active = false
    }
  }, [version])
  useEffect(() => {
    function find(event: KeyboardEvent) {
      if (event.ctrlKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setOpen(true)
        input.current?.focus()
        input.current?.select()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        input.current?.blur()
        select(new Set())
        setJump(null)
        setCursor(-1)
        setOpen(false)
        remembered = { ...remembered, query: '' }
        setFilters(remembered)
      }
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])
  // 직업 체크는 개수 계산 전에 적용한다(공용 · 초보자 장비는 늘 남는다)
  const jobRows = useMemo(
    () => (data?.rows ?? []).filter((row) => matchesJobs(row.reqJob, jobs)),
    [data, jobs]
  )
  const { tabs, kinds, options, matches, familyOptions } = useMemo(
    () => filterOptions(jobRows, group, section, main, hidden, showHidden, families),
    [jobRows, group, section, main, hidden, showHidden, families]
  )
  const selected = kinds.some(([name]) => name === kind) ? kind : '전체'
  const results = useMemo(
    () => searchRows(matches, selected, query, filters.levelOrder),
    [matches, selected, query, filters.levelOrder]
  )
  const suggestions = useMemo(
    () =>
      open && query.trim()
        ? results
            .filter((row) => row.name.toLowerCase().includes(query.trim().toLowerCase()))
            .slice(0, 10)
        : [],
    [results, open, query]
  )
  const icons = useIcons(suggestions.map((row) => row.id).join(','))
  if (failed) return <p role="alert">장비 데이터를 불러오지 못했습니다 ({version})</p>
  if (!data)
    return (
      <p role="status">
        {data === null ? '장비 데이터 없음(' + version + ')' : '장비 데이터 불러오는 중…'}
      </p>
    )
  return (
    <section
      className="equipment-browser flex h-[calc(100vh-65px)] p-3 min-h-80 gap-3 text-small text-app-text"
      onMouseDown={(e) => {
        const target = e.target as HTMLElement
        // 스크롤바를 누른 것은 선택 해제로 보지 않는다(누른 점이 요소의 내용 영역 밖)
        if (
          e.nativeEvent.offsetX >= target.clientWidth ||
          e.nativeEvent.offsetY >= target.clientHeight
        )
          return
        if (!target.closest('[data-row],button,input,label,[role=listbox]')) select(new Set())
      }}
    >
      <aside className="w-[280px] shrink-0 overflow-auto border-r border-app-border pr-3">
        <label className="flex flex-col gap-2 pb-3 font-semibold">
          장비 검색
          <input
            ref={input}
            className="field-input w-full"
            placeholder="이름 또는 ID 검색 (Ctrl+F)"
            value={query}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => {
              setOpen(true)
              change({ query: e.target.value })
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              const n = suggestions.length
              if (e.key === 'Enter') {
                e.preventDefault()
                confirmSearch(query, suggestions[cursor] ?? results[0])
              }
              if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                setCursor(
                  e.key === 'ArrowDown' ? (cursor + 1) % n : cursor <= 0 ? n - 1 : cursor - 1
                )
              }
            }}
          />
        </label>
        {suggestions.map((row, i) => (
          <button
            key={row.id}
            className="flex w-full items-center gap-2 border-b border-app-border py-1 hover:bg-app-surface-2 aria-pressed:bg-app-accent-bg"
            aria-pressed={cursor === i}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => confirmSearch(query, row)}
          >
            <span className="size-8 shrink-0">
              {icons[row.id] && (
                <img className="size-8 object-contain" alt="" src={icons[row.id] ?? undefined} />
              )}
            </span>
            <span className="truncate">{row.name}</span>
            <small className="ml-auto text-app-muted">{row.id}</small>
          </button>
        ))}
        <h2 className="border-y border-app-border py-2 font-semibold">최근 검색</h2>
        {recent.map((term) => (
          <div key={term} className="flex hover:bg-app-surface-2">
            <button className="flex-1 truncate py-2 text-left" onClick={() => confirmSearch(term)}>
              {term}
            </button>
            <button
              className="px-2"
              aria-label={term + ' 삭제'}
              onClick={() => historyUpdate(recent.filter((x) => x !== term))}
            >
              ×
            </button>
          </div>
        ))}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold">장비 정보</h1>
          <span className="mr-auto tabular-nums text-app-muted">
            {results.length.toLocaleString()}건
          </span>
          <div className="flex gap-3">
            <label>
              <input
                type="checkbox"
                disabled={group === '캐시'}
                checked={main && group !== '캐시'}
                onChange={() => change({ main: !main })}
              />{' '}
              주력 아이템만
            </label>
            <label>
              <input
                type="checkbox"
                checked={showHidden}
                onChange={() => change({ showHidden: !showHidden })}
              />{' '}
              숨긴 아이템 보기
            </label>
          </div>
        </div>
        {/* 세트 계열 체크는 1차 탭과 같은 줄 오른쪽에 둔다(높이 절약) */}
        <div className="flex items-end gap-4 border-b border-app-border">
          <PageTabs
            className="min-w-0 shrink-0"
            name="장비 분류"
            tabs={tabs}
            active={group}
            onSelect={(id) => {
              const next = id as Group
              change({
                group: next,
                section: next === '무기' ? '한손무기' : next === '방어구' ? '방어구' : '',
                kind: ''
              })
            }}
          />
          {familyOptions.length > 0 && (
            <fieldset
              aria-label="세트 계열"
              className="ml-auto flex flex-wrap justify-end gap-x-4 gap-y-1 pb-1"
            >
              {familyOptions.map(({ name, count }) => (
                <label key={name} className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={families.includes(name)}
                    onChange={(e) =>
                      change({
                        families: e.target.checked
                          ? [...families, name]
                          : families.filter((x) => x !== name)
                      })
                    }
                  />
                  {name} ({count.toLocaleString()})
                </label>
              ))}
            </fieldset>
          )}
        </div>
        <div className="flex items-center gap-4">
          {options.length > 0 && (
            <SlideToggle
              label="세부 분류"
              options={options}
              value={section}
              onChange={(section) => change({ section, kind: '' })}
            />
          )}
          {/* 부위 · 종류는 선택 상자. 처음엔 비어 있고(전체와 같다) 「전체」도 고를 수 있다 */}
          <Select
            aria-label="부위"
            size="sm"
            className="w-56"
            value={kinds.some(([name]) => name === kind) ? kind : ''}
            options={kinds.map(([name, count]) => ({
              value: name,
              label: name + ' (' + count.toLocaleString() + ')'
            }))}
            onChange={(next) => change({ kind: next })}
          />
          <fieldset aria-label="착용 직업" className="ml-auto flex items-center gap-x-4">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={jobs.length === jobBits.length}
                onChange={() =>
                  change({ jobs: jobs.length === jobBits.length ? [] : jobBits.map(([n]) => n) })
                }
              />
              전체
            </label>
            {jobBits.map(([name]) => (
              <label key={name} className="flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={jobs.includes(name)}
                  onChange={(e) =>
                    change({
                      jobs: e.target.checked ? [...jobs, name] : jobs.filter((x) => x !== name)
                    })
                  }
                />
                {name}
              </label>
            ))}
          </fieldset>
        </div>
        <EquipmentTable
          rows={results}
          levelOrder={filters.levelOrder}
          onLevelOrder={() => change({ levelOrder: filters.levelOrder === 'asc' ? 'desc' : 'asc' })}
          sets={data.sets}
          version={version}
          selection={selection}
          select={select}
          jump={jump}
          hidden={hidden}
          onHide={(hide) => {
            const next = new Set(hidden)
            for (const id of selection) {
              if (hide) next.add(id)
              else next.delete(id)
            }
            save('hidden', [...next])
            setHidden(next)
            change({})
          }}
        />
      </div>
    </section>
  )
}
