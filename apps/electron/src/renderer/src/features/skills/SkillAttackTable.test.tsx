// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { it, expect, vi } from 'vitest'
import { SkillAttackTable } from './SkillAttackTable'

it('숨김과 더미를 제외하고 마스터리 순서와 스킬 코어 부속의 위치를 유지한다', async () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const skills = ['부속', '둘', '숨김', '부모', '더미', '하나', '셋'].map((skillId) => ({
    skillId,
    skillName: skillId,
    jobId: '114',
    invisible: true,
    maxLevel: 30
  }))
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('api', {
    listSkillData: async () => skills,
    listSkillImages: async () => [],
    listSkillGroups: async () => ({ hidden: [{ skillId: '숨김' }] }),
    listSkillBonds: async () => ({
      dummies: ['더미'],
      bonds: [
        {
          tier: 'sixth',
          job: 'hero',
          core: '가',
          members: [{ skillId: '하나' }, { skillId: '둘' }]
        },
        { tier: 'sixth', job: 'hero', core: '나', members: [{ skillId: '셋' }] }
      ],
      sixthParts: [{ job: 'hero', parent: '부모', members: [{ skillId: '부속' }] }]
    }),
    listSkillAttacks: async () =>
      Object.fromEntries(
        skills.map((s) => [
          s.skillId,
          { h: '100% 데미지로 2번, 일반 몬스터 공격 시 데미지 290%p 증가', formulas: {} }
        ])
      )
  })
  try {
    await act(async () =>
      root.render(
        <SkillAttackTable
          version="1.2.422"
          onDetailChange={() => {}}
          group={{
            source: 'taxonomy',
            classKey: 'hero',
            representativeJobId: '114',
            representativeName: '히어로',
            advancements: [{ jobId: '114', jobName: '히어로', stage: 6, requiresReview: false }]
          }}
        />
      )
    )
    expect(
      Array.from(
        host.querySelectorAll('tbody tr'),
        (tr) => tr.querySelector('button')?.textContent ?? tr.textContent
      )
    ).toEqual(['6차', '가', '하나', '둘', '나', '셋', '스킬 코어', '부모', '부속'])
    const toggle = host.querySelectorAll<HTMLButtonElement>('[aria-pressed]')
    expect(toggle[1].getAttribute('aria-pressed')).toBe('true')
    await act(async () => toggle[0].click())
    expect(host.querySelector('tbody')?.textContent).toContain('+290%p (일반)')
    expect(host.querySelector('tbody')?.textContent).toContain('390')
    await act(async () => toggle[1].click())
    expect(host.querySelector('tbody')?.textContent).not.toContain('+290%p')
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})
