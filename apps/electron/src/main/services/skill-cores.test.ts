import { expect, it } from 'vitest'

import { classifyCores, coreJobs } from './skill-cores'

const skill = (skillID: string, jobID: string, skillName: string, invisible = 'False') => ({
  skillID,
  jobID,
  skillName,
  invisible
})
const jobs = coreJobs([
  {
    displayName: '히어로',
    classGroupKeys: ['warrior'],
    advancements: [
      { jobId: '112', stage: '4' },
      { jobId: '114', stage: '6' }
    ]
  },
  {
    displayName: '아크메이지(불,독)',
    classGroupKeys: ['mage'],
    advancements: [{ jobId: '212', stage: '4' }]
  }
])
const skills = [
  skill('1121008', '112', '브랜디쉬'),
  skill('2121005', '212', '플레임 오브'),
  skill('1001005', '100', '파이널 어택'),
  skill('400000005', '40000', '쓸만한 어드밴스드 블레스'),
  skill('400001009', '40000', '블링크'),
  skill('400004001', '40000', '브랜디쉬 강화'),
  skill('400004002', '40000', '파이널 어택 강화'),
  skill('400004140', '40000', '플레임 오브 강화'),
  skill('400007002', '40000', '폭주하는 힘 I'),
  skill('400011001', '40001', '소드 오브 버닝 소울'),
  skill('400011127', '40001', '라이트 오브 커리지'),
  skill('1141000', '114', '레이징 블로우 VI'),
  skill('500001000', '50000', '솔 야누스'),
  skill('500004001', '50000', '소드 오브 버닝 소울 강화'),
  skill('500004135', '50000', '라이트 오브 커리지 강화'),
  skill('500004999', '50000', '프라이멀 블룸 강화'),
  skill('500061010', '50006', '라이트 오브 커리지')
]
const helps = [
  { skillID: '500004001', h: '소드 오브 버닝 소울의 최종 데미지 #damR_6th% 증가' },
  { skillID: '500004999', h: '프라이멀 블룸 지속 중 어시스트 데미지 증가\\n#s%p' }
]

it('splits 5th-job cores by the skillID digit after the jobID and keeps the file order', () => {
  const [common, enhance, special, branch] = classifyCores(skills, helps, jobs, 'fifth')
  expect(common.rows.map((r) => r.group)).toEqual(['패시브', '액티브'])
  expect(enhance.rows.map((r) => [r.skillName, r.group, r.source])).toEqual([
    ['브랜디쉬 강화', '전사', '히어로'],
    // 직업 DB에 없는 jobID(전사 1차 공용 100)는 jobID를 보이고, 직업군은 앞 강화를 따른다.
    ['파이널 어택 강화', '전사', '100'],
    ['플레임 오브 강화', '마법사', '아크메이지(불,독)']
  ])
  expect(special.rows.map((r) => r.skillName)).toEqual(['폭주하는 힘 I'])
  expect(branch.rows.map((r) => r.group)).toEqual(['전사', '전사'])
})

it('splits 6th cores into common, enhancement kinds and merged copies (job cores live in the skill list)', () => {
  const sections = classifyCores(skills, helps, jobs, 'sixth')
  expect(sections.map((s) => s.id)).toEqual(['common', 'enhance', 'merged'])
  const [common, enhance, merged] = sections
  expect(common.rows.map((r) => r.skillName)).toEqual(['솔 야누스'])
  expect(enhance.rows.map((r) => [r.skillName, r.group, r.source])).toEqual([
    ['소드 오브 버닝 소울 강화', '단순형', '전사'],
    ['라이트 오브 커리지 강화', '병합형', '전사'],
    ['프라이멀 블룸 강화', '기타', undefined]
  ])
  expect(merged.rows.map((r) => r.skillId)).toEqual(['500061010'])
})
