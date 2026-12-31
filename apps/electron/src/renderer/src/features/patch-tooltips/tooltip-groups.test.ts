import { expect, it } from 'vitest'

import type { JobGroup } from '../../../../shared/job-data'
import type { TooltipImage } from '../../../../shared/patch-tooltips'

import { groupTooltips, jobIdOf } from './tooltip-groups'

const image = (skillId: string, job: string): TooltipImage => ({
  file: `스킬_${skillId}[${job}]_변경.png`,
  skillId,
  job,
  kind: 'changed'
})

const group = (name: string, stages: [string, number][]) =>
  ({
    classKey: name,
    representativeJobId: stages.at(-1)![0],
    representativeName: name,
    advancements: stages.map(([jobId, stage]) => ({ jobId, stage }))
  }) as unknown as JobGroup

const jobs = [
  group('히어로', [
    ['100', 1],
    ['110', 2],
    ['111', 3],
    ['112', 4],
    ['114', 6]
  ]),
  group('팔라딘', [
    ['100', 1],
    ['120', 2]
  ])
]

it('스킬 ID에서 jobID를 뺀다', () => {
  expect(jobIdOf('1121015')).toBe('112')
  expect(jobIdOf('400011112')).toBe('40001')
  expect(jobIdOf('0001')).toBe('0')
})

it('직업 → 차수로 묶고, 하이퍼 · 공용 묶음을 나눈다', () => {
  const groups = groupTooltips(
    [
      image('1141002', '히어로(6차)'),
      image('1121015', '히어로'),
      image('1121050', '히어로'),
      image('1001008', '검사'),
      image('400011112', '5차(전사)')
    ],
    jobs,
    new Map([
      ['1121015', { name: '레이징 블로우', hyper: false }],
      ['1121050', { name: '발할라', hyper: true }]
    ])
  )
  expect(groups.map((g) => [g.job, g.count])).toEqual([
    ['히어로', 4],
    ['팔라딘', 1],
    ['5차(전사)', 1]
  ])
  expect(groups[0].stages.map((s) => [s.label, s.items.map((i) => i.skillId)])).toEqual([
    ['1차', ['1001008']],
    ['4차', ['1121015']],
    ['하이퍼', ['1121050']],
    ['6차', ['1141002']]
  ])
  expect(groups[0].stages[1].items[0].name).toBe('레이징 블로우')
  expect(groups[2].stages).toEqual([
    { stage: '', label: '', items: [expect.objectContaining({ skillId: '400011112' })] }
  ])
})
