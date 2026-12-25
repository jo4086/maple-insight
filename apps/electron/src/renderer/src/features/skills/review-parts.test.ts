import { describe, expect, it } from 'vitest'

import { jobIdOf, reviewParts } from './review-parts'

describe('reviewParts', () => {
  it('note가 붙은 부속만 직업 이름 순으로 모은다', () => {
    const rows = reviewParts([
      {
        job: 'viper',
        jobName: '바이퍼',
        parent: '5141005',
        parentName: '씨 서펜트 VI',
        members: [
          {
            skillId: '5141006',
            skillName: '씨 서펜트 인레이지 VI',
            show: true,
            note: '설명 없음: 아이콘만 다름'
          },
          { skillId: '5141007', skillName: '확실한 부속', show: true }
        ]
      },
      {
        job: 'aran',
        jobName: '아란',
        parent: '21141014',
        parentName: '아드레날린 맥시멈 VI',
        members: [
          {
            skillId: '21141015',
            skillName: '얼음 파동',
            show: true,
            note: '설명 없음: 아이콘만 다름'
          }
        ]
      }
    ])
    expect(rows.map((r) => r.skillId)).toEqual(['5141006', '21141015'])
    expect(rows[0]).toMatchObject({ jobName: '바이퍼', parentName: '씨 서펜트 VI', show: true })
  })

  it('skillID 앞자리로 jobID를 구한다', () => {
    expect(jobIdOf('21141015')).toBe('2114')
    expect(jobIdOf('164141032')).toBe('16414')
  })
})
