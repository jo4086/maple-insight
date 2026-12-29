// @vitest-environment jsdom
import { MemoryRouter } from 'react-router'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { SkillStatsView } from './SkillStatsView'

it('직업을 선택하고 스킬 상세와 캐시된 툴팁을 확인한다', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const readSkillTooltip = vi
    .fn()
    .mockResolvedValueOnce('data:image/png;base64,AA==')
    .mockResolvedValue(null)
  const skill = { jobId: '110', skillId: '1100000', skillName: '마스터리' }
  const renderSkillTooltips = vi.fn().mockResolvedValue('생성 2개 · 실패 0개')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listSkillJobs: async () => ({
      jobGroups: [
        {
          representativeName: '히어로',
          representativeJobId: '112',
          advancements: [{ jobId: '110', stage: 2 }]
        }
      ]
    }),
    listSkillData: async () => [
      skill,
      { ...skill, skillId: '2', skillName: '두번째' },
      { ...skill, skillId: '3', invisible: true },
      { ...skill, skillId: '4' },
      { ...skill, skillId: '5' }
    ],
    listSkillGroups: async () => ({ hidden: [{ skillId: '4' }] }),
    listSkillBonds: async () => ({ dummies: ['5'] }),
    listSkillAttacks: async () => ({
      '2': {
        h: '#damage%의 데미지로 3번 공격',
        formulas: { damage: '541', cancelableTime: '210' },
        action: { actions: [{ name: 'quadrupleThrow', delay: 660 }], keyDown: false }
      }
    }),
    listSkillStats: async () => ({
      '1100000': {
        type: '패시브',
        attack: false,
        pieces: [
          { text: '힘 #x', key: 'x', formula: '10', value: 10, category: '상시', stat: 'str' }
        ]
      },
      '2': { type: '혼합', attack: true, pieces: [] }
    }),
    listSkillImages: async () => [{ skillId: '1100000', icon: 'icon' }],
    readSkillTooltip,
    renderSkillTooltips,
    onSkillTooltipProgress: () => () => undefined,
    skillGroupDetail: async () => ({ skill: {}, common: [], levels: [], maxLevel: 1, h: null })
  })
  try {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <SkillStatsView version="1.2.422" />
        </MemoryRouter>
      )
    )
    await act(async () => host.querySelector<HTMLButtonElement>('[data-affiliation]')!.click())
    // 차수 구분 줄(2차) 아래 스킬 행
    // 맨 위 상시 합계 줄, 그 아래 차수 구분 줄(2차)
    expect(host.querySelector('tbody tr[aria-label="상시 합계"]')!.textContent).toContain('10')
    expect(host.querySelector('tbody tr[aria-label="2차"]')!.textContent).toBe('2차')
    const rows = host.querySelectorAll('tbody tr:not([aria-label])')
    expect(rows.length).toBe(2)
    expect(rows[0].className).toContain('bg-app-accent-bg')
    expect(rows[1].className).toContain('bg-app-warning-bg')
    expect(rows[1].textContent).toContain('공격')
    expect(rows[0].textContent).toContain('마스터리')
    await act(async () => rows[0].querySelector('button')!.click())
    expect(host.textContent).toContain('추출 결과')
    expect(host.textContent).toContain('힘 #x')
    async function hover(i: number, type = 'mouseover') {
      await act(async () => {
        rows[i]
          .querySelector('td:nth-child(2) span')!
          .dispatchEvent(new MouseEvent(type, { bubbles: true }))
      })
    }
    await hover(0)
    expect(host.querySelector('[role=tooltip] img')).toBeTruthy()
    await hover(0, 'mouseout')
    await hover(0)
    expect(readSkillTooltip).toHaveBeenCalledTimes(1)
    await hover(0, 'mouseout')
    await hover(1)
    expect(host.textContent).toContain('툴팁 이미지 없음')
    await act(async () => rows[0].querySelector('button')!.click())
    expect(host.textContent).not.toContain('추출 결과')
    await act(async () =>
      [...host.querySelectorAll<HTMLButtonElement>('section button')]
        .find((b) => b.textContent === '툴팁 이미지 만들기')!
        .click()
    )
    expect(renderSkillTooltips).toHaveBeenCalledWith({
      version: '1.2.422',
      skillIds: ['1100000', '2']
    })
    expect(host.textContent).toContain('생성 2개')
    const tabs = host.querySelectorAll<HTMLButtonElement>('[role=tab]')
    await act(async () => tabs[1].click())
    expect(host.textContent).toContain('페이즈 1')
    expect(host.querySelector('tbody')?.textContent).toContain('541')
    await act(async () => host.querySelector<HTMLButtonElement>('tbody button')!.click())
    expect(host.textContent).toContain('공격 추출 결과')
    expect(host.textContent).toContain('액션 660 − 캔슬 210 = 450ms')
    await act(async () => tabs[0].click())
    expect(host.textContent).toContain('상시 합계')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
