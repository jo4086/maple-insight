// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'

import { SkillGroupsView } from './SkillGroupsView'

// jsdom은 표와 스크롤 영역의 실제 높이를 계산하지 않는다.
beforeEach(() => {
  const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(450)
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(45)
  return () => {
    viewport.mockRestore()
    height.mockRestore()
  }
})

it('renders details on demand, groups selected candidates and reverses the saved revision', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const members = ['001', '002'].map((skillId, i) => ({
    skillId,
    jobId: String(i),
    skillName: '테스트'
  }))
  const row = {
    name: '테스트',
    kind: 'same',
    formulaCount: 1,
    invisibleCount: 1,
    jobCount: 2,
    members: members.map((m) => ({
      ...m,
      formula: 'x=3',
      jobName: '전사',
      invisible: m.jobId === '1'
    }))
  }
  const group = { name: row.name, key: 'g001', members, hidden: true, revision: 2 }
  const listSkillGroups = vi
    .fn()
    .mockResolvedValueOnce({
      groups: [],
      hidden: [],
      candidates: [row, { ...row, name: '다른 공식', kind: 'diff', formulaCount: 2 }]
    })
    .mockResolvedValue({ groups: [group], hidden: [], candidates: [] })
  const applySkillGroupChanges = vi
    .fn()
    .mockResolvedValueOnce({ groups: [group], changed: 1 })
    .mockResolvedValue({ groups: [], changed: 1 })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups,
    applySkillGroupChanges
  })
  async function click(label: string) {
    const button = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.startsWith(label)
    )
    expect(button).toBeDefined()
    await act(async () => button!.click())
  }
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.textContent).not.toContain('정보 보기')
    await click('펼치기')
    expect(host.textContent).toContain('정보 보기')
    await click('복사본 · 같은 공식 전체 선택')
    await click('묶고 숨기기')
    expect(applySkillGroupChanges).toHaveBeenCalledWith('1.2.421', {
      hideCreated: true,
      changes: { create: [{ name: row.name, members }] }
    })
    await click('되돌리기')
    expect(applySkillGroupChanges.mock.calls[1][1].changes.delete).toEqual([
      { key: 'g001', expectedRevision: 2 }
    ])
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('filters hidden members, inspects a skill and creates only the checked subset', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const members = ['001', '002', '003'].map((skillId) => ({
    skillId,
    jobId: skillId,
    skillName: 'A'
  }))
  const data = {
    groups: [{ key: 'g', name: '비공개', hidden: true, members }],
    hidden: [members[1]],
    candidates: [{ name: 'A', kind: 'same', members, jobCount: 3, invisibleCount: 0 }]
  }
  const applySkillGroupChanges = vi.fn().mockResolvedValue({ groups: [], changed: 0 })
  const skillGroupDetail = vi.fn().mockResolvedValue({
    skill: { skillID: '001', skillName: '테스트' },
    h: null,
    maxLevel: 3,
    levels: [{ level: 3, desc: '첫째\\n둘째' }],
    common: [{ name: 'x', value: '3' }]
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups: vi.fn().mockResolvedValue(data),
    skillGroupDetail,
    applySkillGroupChanges
  })
  const click = async (selector: string) =>
    act(async () => host.querySelector<HTMLElement>(selector)!.click())
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.textContent).not.toContain('정보 보기')
    await click('tbody td:nth-child(2)')
    expect(host.textContent).not.toContain('002')
    await click('label input')
    expect(host.textContent).toContain('002')
    const submit = host.querySelector<HTMLButtonElement>(
      '[data-member-actions] button:nth-child(2)'
    )!
    const single = host.querySelector<HTMLButtonElement>(
      '[data-member-actions] button:nth-child(3)'
    )!
    expect(single.disabled).toBe(true)
    await click('[aria-label="001 선택"]')
    expect(submit.disabled).toBe(true)
    expect(single.disabled).toBe(false)
    await click('[aria-label="003 선택"]')
    expect(submit.disabled).toBe(false)
    const parent = host.querySelector<HTMLInputElement>('[aria-label="A 선택"]')!
    expect(parent.checked).toBe(false)
    await click('[aria-label="002 선택"]')
    expect(parent.checked).toBe(true)
    await click('[aria-label="002 선택"]')
    expect(parent.checked).toBe(false)
    await click('[data-inspect]')
    expect(skillGroupDetail).toHaveBeenCalledWith({ version: '1.2.421', skillId: '001' })
    expect(host.textContent).not.toContain('첫째')
    await click('[data-section="스킬 레벨"]')
    await click('aside input ~ button:last-child')
    expect(host.textContent).toContain('첫째\n둘째')
    const level = host.querySelector<HTMLInputElement>('aside input')!
    for (const [raw, expected] of [
      ['-1', '1'],
      ['12', '3'],
      ['2', '2']
    ]) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(level, raw)
        level.dispatchEvent(new Event('input', { bubbles: true }))
      })
      expect(level.value).toBe(expected)
    }
    const handle = host.querySelector('[role="separator"]')!
    await act(async () => {
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    })
    // 표 쪽으로 40px 당기면 패널 한 칸이 40px 넓어진다.
    expect(localStorage.getItem('maple-insight-skill-groups-panel-width')).toBe('600')
    await act(async () => submit.click())
    expect(applySkillGroupChanges).toHaveBeenCalledWith('1.2.421', {
      hideCreated: true,
      changes: { create: [{ name: 'A', members: [members[0], members[2]] }] }
    })
    await click('label input')
    await click('section > div button:nth-of-type(2)')
    expect(host.textContent).not.toContain('비공개')
    await click('label input')
    expect(host.textContent).toContain('비공개')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('shows only hidden groups when that filter is on, regardless of the show-hidden box', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const members = [
    { skillId: '1', jobId: '1', skillName: 'A' },
    { skillId: '2', jobId: '2', skillName: 'A' }
  ]
  const group = { revision: 1, updatedAt: new Date(0), note: null, hiddenReason: null, members }
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups: vi.fn().mockResolvedValue({
      groups: [
        { ...group, key: 'g1', name: '보이는 묶음', hidden: false },
        { ...group, key: 'g2', name: '숨긴 묶음', hidden: true }
      ],
      hidden: [],
      candidates: []
    })
  })
  const box = (label: string) =>
    [...host.querySelectorAll('label')]
      .find((l) => l.textContent?.includes(label))!
      .querySelector('input')!
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/?view=groups']}>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.textContent).toContain('보이는 묶음')
    expect(host.textContent).not.toContain('숨긴 묶음')
    await act(async () => box('숨긴 항목만 보기').click())
    expect(host.textContent).toContain('숨긴 묶음')
    expect(host.textContent).not.toContain('보이는 묶음')
    await act(async () => box('숨김 항목 보기').click())
    expect(host.textContent).not.toContain('보이는 묶음')
    await act(async () => box('숨긴 항목만 보기').click())
    expect(host.textContent).toContain('보이는 묶음')
    expect(host.textContent).toContain('숨긴 묶음')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('lists excluded skills in their own tab and releases the checked ones', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const applySkillGroupChanges = vi.fn().mockResolvedValue({ groups: [], changed: 1 })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups: vi.fn().mockResolvedValue({
      groups: [],
      hidden: [
        { skillId: '80001800', skillName: '느와르 카르트', jobId: '800018', reason: '제외' }
      ],
      candidates: []
    }),
    applySkillGroupChanges
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/?view=excluded']}>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain(
      '제외 1'
    )
    expect(host.textContent).toContain('느와르 카르트')
    const box = host.querySelector<HTMLInputElement>('[aria-label="80001800 선택"]')!
    await act(async () => box.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })))
    const release = [...host.querySelectorAll('button')].find((b) => b.textContent === '제외 해제')!
    await act(async () => release.click())
    expect(applySkillGroupChanges).toHaveBeenCalledWith('1.2.421', {
      changes: { showSkills: ['80001800'] }
    })
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('shows each link skill with its owner, merged, receiver and dummy skillIDs', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const member = (skillId: string, jobId: string, role: string) => ({
    skillId,
    jobId,
    role,
    skillName: '데들리 인스팅트',
    variant: null
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listLinkSkills: vi.fn().mockResolvedValue([
      {
        name: '데들리 인스팅트',
        jobGroup: '영웅',
        job: '팬텀',
        sortOrder: 0,
        note: null,
        members: [member('20030204', '2003', 'owner'), member('80000002', '800000', 'receiver')]
      },
      {
        name: '인빈서블 빌리프',
        jobGroup: '모험가',
        job: '전사',
        sortOrder: 1,
        note: null,
        members: [
          member('0000252', '000', 'owner'),
          member('80002758', '800027', 'merged'),
          member('80002759', '800027', 'receiver'),
          member('80004270', '800042', 'dummy')
        ]
      }
    ]),
    listSkillGroups: vi.fn().mockResolvedValue({ groups: [], hidden: [], candidates: [] })
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/?view=links']}>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    expect(host.querySelector('[role="tab"][aria-selected="true"]')!.textContent).toContain(
      '링크 2'
    )
    const merged = host.querySelectorAll('tbody tr')[1]
    expect(merged.textContent).toContain('80002758, 80002759')
    expect(merged.textContent).not.toContain('80004270')
    const row = host.querySelector('tbody tr')!
    expect(row.textContent).toContain('팬텀')
    expect(row.textContent).toContain('20030204')
    expect(row.textContent).toContain('80000002')
    await act(async () =>
      host.querySelector<HTMLElement>('[aria-expanded]:not([role="combobox"])')!.click()
    )
    const members = host.querySelector('[data-link-members]')!.textContent
    expect(members).toContain('본인용')
    expect(members).toContain('링크용')
    await act(async () => host.querySelectorAll<HTMLElement>('[aria-expanded]')[1]!.click())
    const roles = host.querySelectorAll('[data-link-members]')[1].textContent
    expect(roles).toContain('링크용')
    expect(roles).toContain('더미')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('shows a saved memo per skillID and saves edits on blur', async () => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const members = ['31141500', '31141501'].map((skillId) => ({
    skillId,
    jobId: '3114',
    skillName: '나이트메어',
    formula: 'x=1',
    jobName: '데몬 슬레이어',
    invisible: skillId !== '31141500'
  }))
  const row = {
    name: '나이트메어',
    kind: 'diff',
    formulaCount: 2,
    invisibleCount: 1,
    jobCount: 1,
    members
  }
  const saveSkillMemo = vi
    .fn()
    .mockResolvedValue({ skillId: '31141501', memo: '지속시간 정보', updatedAt: new Date(0) })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi
      .fn()
      .mockResolvedValue([{ skillId: '31141500', memo: '본체', updatedAt: new Date(0) }]),
    saveSkillMemo,
    listSkillGroups: vi.fn().mockResolvedValue({ groups: [], hidden: [], candidates: [row] })
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    await act(async () =>
      host.querySelector<HTMLElement>('[aria-expanded]:not([role="combobox"])')!.click()
    )
    const inputs = host.querySelectorAll<HTMLInputElement>('[data-memo]')
    expect([...inputs].map((i) => i.value)).toEqual(['본체', ''])
    const input = inputs[1]
    await act(async () => {
      input.focus()
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, ' 지속시간 정보 ')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => input.blur())
    expect(saveSkillMemo).toHaveBeenCalledWith('31141501', ' 지속시간 정보 ')
    expect(host.querySelectorAll<HTMLInputElement>('[data-memo]')[1].value).toBe('지속시간 정보')
    // 바뀌지 않은 메모는 다시 저장하지 않는다.
    await act(async () => host.querySelectorAll<HTMLInputElement>('[data-memo]')[0].focus())
    await act(async () => host.querySelectorAll<HTMLInputElement>('[data-memo]')[0].blur())
    expect(saveSkillMemo).toHaveBeenCalledOnce()
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})

it('keeps compare tabs per main skill, restores them and remembers them across restarts', async () => {
  localStorage.clear()
  const host = document.createElement('div')
  document.body.append(host)
  const ids = ['100000', '100001', '100002', '200000', '200005']
  const hidden = ids.map((skillId) => ({
    skillId,
    skillName: 'S' + skillId,
    jobId: '1',
    reason: '제외'
  }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups: vi.fn().mockResolvedValue({ groups: [], hidden, candidates: [] }),
    skillGroupDetail: vi.fn(async ({ skillId }: { skillId: string }) => ({
      skill: { skillID: skillId, skillName: 'S' + skillId },
      h: null,
      common: [],
      levels: [],
      maxLevel: 1
    }))
  })
  const row = (id: string) =>
    [...host.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes(id))!
  const press = async (id: string, kind: 'inspect' | 'compare') =>
    act(async () => row(id).querySelector<HTMLElement>(`[data-${kind}]`)!.click())
  const tabs = () =>
    [...host.querySelectorAll('[aria-label="비교 탭"] [role="tab"]')].map((t) =>
      t.textContent!.replace('×', '')
    )
  const active = () =>
    host
      .querySelector('[aria-label="비교 탭"] [aria-selected="true"]')
      ?.textContent?.replace('×', '')
  const render = async () => {
    const root = createRoot(host)
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/?view=excluded']}>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    return root
  }
  let root = await render()
  try {
    // 메인이 없으면 비교 보기는 정보 보기처럼 연다.
    await press('100000', 'compare')
    expect(host.querySelector('aside[aria-label="스킬 원본"]')!.textContent).toContain('100000')
    await press('100001', 'compare')
    await press('100002', 'compare')
    expect(tabs()).toEqual(['100001', '100002'])
    expect(active()).toBe('100002')
    expect(host.querySelector('aside[aria-label="비교 스킬 원본"]')!.textContent).toContain(
      'S100002'
    )
    const pressed = (id: string) =>
      row(id).querySelector('[data-compare]')!.getAttribute('aria-pressed') === 'true'
    expect(pressed('100001')).toBe(true)
    expect(pressed('100002')).toBe(true)
    expect(row('100002').querySelector('[data-compare-shown]')).not.toBeNull()
    expect(row('100001').querySelector('[data-compare-shown]')).toBeNull()
    expect(row('100000').querySelector('[data-compare-count]')!.textContent).toBe('비교 2')
    // 손잡이는 하나뿐이고, 비교를 펴 두면 이동량을 두 칸이 반씩 나눈다.
    expect(host.querySelectorAll('[role="separator"]')).toHaveLength(1)
    await act(async () =>
      host
        .querySelector('[role="separator"]')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    )
    expect(localStorage.getItem('maple-insight-skill-groups-panel-width')).toBe('580')
    // 메인 자신은 비교할 수 없다.
    expect(row('100000').querySelector<HTMLButtonElement>('[data-compare]')!.disabled).toBe(true)

    await press('200000', 'inspect')
    expect(tabs()).toEqual([])
    expect(row('100000').querySelector('[data-compare-count]')!.textContent).toBe('비교 2')
    expect(pressed('100001')).toBe(false)
    await press('200005', 'compare')
    expect(tabs()).toEqual(['200005'])
    expect(pressed('200005')).toBe(true)

    await press('100000', 'inspect')
    expect(tabs()).toEqual(['100001', '100002'])
    await act(async () =>
      host.querySelector<HTMLElement>('[aria-label="비교 탭"] [role="tab"]')!.click()
    )
    expect(active()).toBe('100001')
    await act(async () =>
      host.querySelector<HTMLElement>('[aria-label="100001 비교 닫기"]')!.click()
    )
    expect(tabs()).toEqual(['100002'])

    await act(async () => host.querySelector<HTMLElement>('[data-compare-collapse]')!.click())
    expect(tabs()).toEqual([])
    // 접혀 있어도 비교 목록에 있으면 강조는 남는다.
    expect(pressed('100002')).toBe(true)
    expect(host.querySelector('[data-compare-expand]')!.getAttribute('aria-label')).toBe(
      '비교 1개 펼치기'
    )

    // 다시 켜도 남는다.
    await act(async () => root.unmount())
    root = await render()
    await press('100000', 'inspect')
    await act(async () => host.querySelector<HTMLElement>('[data-compare-expand]')!.click())
    expect(tabs()).toEqual(['100002'])
    await press('200000', 'inspect')
    expect(tabs()).toEqual(['200005'])
  } finally {
    await act(async () => root.unmount())
    host.remove()
    localStorage.clear()
    vi.unstubAllGlobals()
  }
})

it('keeps expanded single skills and member checks when scrolling out of view and back', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  document.body.append(host)
  // 실제 브라우저에서 상세 행이 추가·제거될 때 발생하는 tbody 크기 변경을 전달한다.
  let resizeFirst: (height: number) => void
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private notify: (entries: Partial<ResizeObserverEntry>[]) => void) {}
      observe(target: HTMLElement) {
        if (target.matches('tbody[data-index="0"]')) {
          resizeFirst = (height) =>
            this.notify([{ target, borderBoxSize: [{ blockSize: height, inlineSize: 780 }] }])
        }
      }
      unobserve() {}
      disconnect() {}
    }
  )
  const groups = Array.from({ length: 790 }, (_, i) => ({
    key: 'g' + i,
    name: '스킬' + i,
    revision: 1,
    updatedAt: new Date(0),
    hidden: false,
    members: [{ skillId: String(i), jobId: '1', skillName: '스킬' + i }]
  }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listLinkSkills: vi.fn().mockResolvedValue([]),
    listSkillMemos: vi.fn().mockResolvedValue([]),
    listSkillGroups: vi.fn().mockResolvedValue({ groups, hidden: [], candidates: [] })
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter initialEntries={['/?view=singles']}>
          <SkillGroupsView version="1.2.421" />
        </MemoryRouter>
      )
    )
    const table = host.querySelector('table')!
    const viewport = table.parentElement!
    const scroll = (top: number) =>
      act(async () => {
        viewport.scrollTop = top
        viewport.dispatchEvent(new Event('scroll'))
      })
    expect(table.rows.length).toBeLessThan(40)
    await act(async () => table.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click())
    const member = () => table.querySelector<HTMLInputElement>('input[aria-label="0 선택"]')
    await act(async () => member()!.click())
    const checkPadding = (extra: number) => {
      const first = table.querySelector<HTMLElement>('tbody[data-index]')!
      const pad = table.querySelector<HTMLElement>('[data-virtual-pad]')!
      expect(pad.style.height).toBe(Number(first.dataset.index) * 45 + extra + 'px')
    }
    await act(async () => resizeFirst(225))
    await scroll(4500)
    checkPadding(180)
    expect(member()).toBeNull()
    expect(table.textContent).toContain('스킬100')
    expect(table.rows.length).toBeLessThan(40)
    await scroll(0)
    expect(member()?.checked).toBe(true)
    await act(async () => table.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click())
    expect(member()).toBeNull()
    await act(async () => resizeFirst(45))
    await scroll(4500)
    checkPadding(0)
  } finally {
    await act(async () => root.unmount())
    host.remove()
    vi.unstubAllGlobals()
  }
})
