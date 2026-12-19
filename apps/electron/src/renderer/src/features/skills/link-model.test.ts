import { expect, it } from 'vitest'

import type { LinkSkill } from '../../../../shared/skill-groups'

import { exclusiveEffects, exclusiveRule, linkView, withoutRule } from './link-model'

const m = (
  skillId: string,
  role: 'owner' | 'merged' | 'receiver' | 'dummy',
  variant: string | null = null
) => ({
  skillId,
  skillName: 'S',
  jobId: role === 'owner' ? '000' : '800027',
  role,
  variant
})

it('uses the merged skill as the link skill and drops GMS receivers', () => {
  const link: LinkSkill = {
    name: '인빈서블 빌리프',
    jobGroup: '모험가',
    job: '모험가 전사',
    note: null,
    sortOrder: 0,
    updatedAt: new Date(0),
    members: [
      m('0000252', 'owner', '히어로'),
      m('0000253', 'owner', '팔라딘'),
      m('80002758', 'merged'),
      m('80002759', 'dummy', '히어로')
    ]
  }
  const view = linkView(link)
  expect(view.use?.skillId).toBe('80002758')
  expect(view.ownerJobs).toEqual(['히어로', '팔라딘'])
  expect(view.ids.map((i) => i.member.skillId + ' ' + i.tag)).toEqual([
    '0000252 히어로',
    '0000253 팔라딘',
    '80002758 링크용'
  ])
  expect(linkView({ ...link, job: '시그너스 직업군' }).holder).toBe('시그너스')
})

it('reads the exclusive level from the owner description and computes the extra effect', () => {
  const rule = exclusiveRule('설명\\n\\n#c7레벨 : 모험가 전사 직업군은 영구적으로 데미지 증가')
  expect(rule).toMatchObject({ level: 7, target: '모험가 전사' })
  expect(exclusiveRule('#c3레벨 : 메르세데스는 영구적으로 데미지가 증가')?.target).toBe(
    '메르세데스'
  )
  expect(exclusiveRule('#c3레벨 : 미하일은 영구적으로 데미지 증가#')?.line).toBe(
    '#c3레벨 : 미하일은 영구적으로 데미지 증가'
  )
  const owner = new Map([
    ['y', '17+3*x'],
    ['damR', '2*(x-6)*log7(x)']
  ])
  const use = new Map([['y', '17+3*x']])
  expect(exclusiveEffects(owner, use, 6)).toEqual([])
  expect(exclusiveEffects(owner, use, 7)).toEqual(['데미지 2% 증가'])
  expect(exclusiveEffects(owner, use, 9)).toEqual(['데미지 6% 증가'])
  const signus = new Map([
    ['padX', '5+2*x+4*(x-10)*log10(x)'],
    ['madX', '5+2*x+4*(x-10)*log10(x)']
  ])
  const signusUse = new Map([
    ['padX', '5+2*x'],
    ['madX', '5+2*x']
  ])
  expect(exclusiveEffects(signus, signusUse, 11)).toEqual(['공격력과 마력 4 증가'])
})

it('compares owner and link descriptions without the exclusive line', () => {
  expect(withoutRule('설명\\n\\n#c7레벨 : 모험가 전사 직업군은 영구적으로 데미지 증가')).toBe(
    '설명'
  )
  expect(withoutRule('설명')).toBe('설명')
})
