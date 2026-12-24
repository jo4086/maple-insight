import { expect, it } from 'vitest'

import type { JobGroup } from '../../../../shared/job-data'
import type { LinkSkill } from '../../../../shared/skill-groups'

import { sharedSkillPath, zeroStageHidden, zeroStageRule } from './zero-stage'

function job(name: string, zero: string, classGroup: string, mainStat: string): JobGroup {
  return {
    source: 'database',
    classKey: name,
    representativeJobId: zero + '1',
    representativeName: name,
    affiliation: '',
    classGroup: [classGroup],
    databaseMetadata: { displayName: name, mainStat, classGroup: [classGroup] },
    advancements: [
      { jobId: zero, stage: 0, requiresReview: false },
      { jobId: zero + '1', stage: 1, requiresReview: false }
    ]
  } as unknown as JobGroup
}

const owner = (skillId: string, jobId: string, variant: string | null) => ({
  skillId,
  skillName: variant ? `링크(${variant})` : '링크',
  jobId,
  role: 'owner' as const,
  variant
})
const link = (name: string, job: string, members: ReturnType<typeof owner>[]) =>
  ({ name, job, jobGroup: '', members }) as unknown as LinkSkill

const links = [
  link('인빈서블 빌리프', '모험가 전사', [
    owner('0000252', '000', '히어로'),
    owner('0000253', '000', '팔라딘')
  ]),
  link('임피리컬 널리지', '모험가 마법사', [
    owner('0000255', '000', '아크메이지 불, 독'),
    owner('0000257', '000', '비숍')
  ]),
  link('시프 커닝', '모험가 도적', [owner('0000263', '000', '듀얼블레이드')]),
  link('시그너스 블레스', '시그너스 직업군', [
    owner('10000255', '1000', '전사'),
    owner('10000259', '1000', '해적')
  ]),
  link('데몬스 퓨리', '데몬 슬레이어', [owner('30010112', '3001', null)]),
  link('와일드 레이지', '데몬 어벤져', [owner('30010241', '3001', null)]),
  link('아이언 윌', '카이저', [owner('60000222', '6000', null)])
]

it('shows only the job own link variant in 0차', () => {
  expect([...zeroStageRule(job('히어로', '000', '전사', 'STR'), links).visible]).toEqual([
    '0000252'
  ])
  expect([...zeroStageRule(job('비숍', '000', '마법사', 'INT'), links).visible]).toEqual([
    '0000257'
  ])
  expect([
    ...zeroStageRule(job('아크메이지(불,독)', '000', '마법사', 'INT'), links).visible
  ]).toEqual(['0000255'])
  expect([...zeroStageRule(job('듀얼블레이더', '000', '도적', 'LUK'), links).visible]).toEqual([
    '0000263'
  ])
})

it('matches cygnus links by class group and elemental harmony by main stat', () => {
  const rule = zeroStageRule(job('스트라이커', '1000', '해적', 'STR'), links)
  expect([...rule.visible].sort()).toEqual(['10000246', '10000259'])
  expect(rule.names.get('10000259')).toBe('시그너스 블레스')
  expect([...zeroStageRule(job('나이트워커', '1000', '도적', 'LUK'), links).visible]).toEqual([
    '10000249'
  ])
})

it('picks a link by job name when one 0차 jobID owns several links', () => {
  expect([...zeroStageRule(job('데몬어벤져', '3001', '전사', 'HP'), links).visible]).toEqual([
    '30010241'
  ])
  expect([...zeroStageRule(job('카이저', '6000', '전사', 'STR'), links).visible]).toEqual([
    '60000222'
  ])
})

it('hides every other 0차 skill and keeps own link visible even if hidden before', () => {
  const rule = zeroStageRule(job('히어로', '000', '전사', 'STR'), links)
  const hidden = zeroStageHidden(
    new Set(['0000252', '1001']),
    [
      { skillId: '0000252', jobId: '000' },
      { skillId: '0001075', jobId: '000' },
      { skillId: '1001', jobId: '0001' }
    ],
    rule
  )
  expect([...hidden].sort()).toEqual(['0001075', '1001'])
})

it('links 5th shared cores (40000) to the 5th common tab, but not per-job coefficient cores', () => {
  const s = (skillName: string, jobId = '40000') => ({ skillId: '400001008', skillName, jobId })
  expect(sharedSkillPath(s('에르다 노바'))).toBe('/skill/common?tab=fifth&skillId=400001008')
  expect(sharedSkillPath(s('에르다 퍼미에이션'))).toBe('/skill/common?tab=fifth&skillId=400001008')
  expect(sharedSkillPath(s('에르다 샤워'))).toBeUndefined()
  expect(sharedSkillPath(s('스파이더 인 미러'))).toBeUndefined()
  expect(sharedSkillPath(s('에르다 노바', '1120'))).toBeUndefined()
  expect(sharedSkillPath({ skillId: '1', skillName: '정령의 축복', jobId: '000' })).toBe(
    '/skill/common?skillId=0000012'
  )
})
