import { expect, it } from 'vitest'
import { attackSheet, attackDelay, delays, extractPhases, type AttackSkill } from './skill-attack'

function skill(
  skillId: string,
  skillName: string,
  h: string,
  formulas: Record<string, string> = {}
): AttackSkill {
  return {
    skillId,
    skillName,
    h,
    formulas,
    stage: 4,
    maxLevel: 30,
    jobId: '112',
    skillDesc: null,
    hyper: 0,
    invisible: false,
    reqSkill: null,
    reqSkillLevel: null,
    reqLevel: null
  }
}

it('마크 오브 팬텀의 궤적과 표식 수식을 구분한다', () => {
  const mark = skill(
    '400041040',
    '마크 오브 팬텀',
    '#damage%의 데미지로 #attackCount번 공격하는 궤적이 #q번 발동한 후 #s%의 데미지로 #z번 공격하는 표식이 #u번 발동',
    { damage: '425+17*x', attackCount: '6', q: '7', s: '650+26*x', z: '15', u: '2' }
  )
  const row = attackSheet([mark]).rows[0]
  expect(row.needsReview).toBe(true)
  expect(row.phases[0].damage.formula).toBe('425+17*x')
  expect(row.phases.map((p) => [p.finalDamage, p.finalHits, p.finalCasts])).toEqual([
    [935, 6, 7],
    [1430, 15, 2]
  ])
})
it('쿼드러플 스로우의 숫자와 다음 문장의 발동을 분리한다', () => {
  const phases = extractPhases(
    '#damage%의 데미지로 3번, #x%의 데미지로 1번 공격\\n5회 발생',
    new Map([
      ['damage', '100'],
      ['x', '200']
    ]),
    10
  )
  expect(phases.map((p) => [p.damage.value, p.hits.value, p.casts.value])).toEqual([
    [100, 3, 1],
    [200, 1, 1]
  ])
})
it('6차 의존성과 보너스 어택을 모든 페이즈에 적용하며 0레벨과 해제도 반영한다', () => {
  const target = skill('1', '별', '100% 데미지로 2번, 200%의 데미지로 3번 공격 4회 반복')
  const source = {
    ...skill('2', '달', '[패시브 효과 : 별의 데미지 #damPlus%p 증가]', { damPlus: '5+x' }),
    stage: 6
  }
  const hyper = {
    ...skill('3', '별-보너스 어택', '공격 횟수 #attackCount 증가', { attackCount: '1' }),
    hyper: 1
  }
  const input = [target, source, hyper]
  const row = attackSheet(input, { '2': 10 }).rows[0]
  expect(row.phases.map((p) => [p.finalDamage, p.finalHits])).toEqual([
    [115, 3],
    [215, 4]
  ])
  expect(row.deps[0]).toMatchObject({ source: '달', amount: 15 })
  expect(attackSheet(input, { '2': 0 }, { '3': false }).rows[0].phases[0]).toMatchObject({
    finalDamage: 100,
    finalHits: 2
  })
})
it('레이징 블로우의 강화 분기만 계산하고 일반은 대체로 남긴다', () => {
  const target = skill(
    '1121008',
    '레이징 블로우',
    '320% 데미지로 4번 공격\\n강화 : 387%의 데미지로 4번 공격'
  )
  const row = attackSheet([target]).rows[0]
  expect(row.phases.map((p) => p.finalDamage)).toEqual([387])
  expect(row.alternate[0].damage.value).toBe(320)
  expect(row.needsReview).toBe(false)
})
it('조건부 문장은 미적용, 스플릿은 선택 적용, 방무는 곱연산한다', () => {
  const target = skill('1', '별', '100% 데미지로 2번', { ignoreMobpdpR: '20' })
  const hyper = (kind: string, h: string) => ({ ...skill(kind, '별-' + kind, h), hyper: 1 })
  const sheet = attackSheet(
    [
      target,
      hyper('리인포스', '콤보 카운터 1개 당 최종 데미지 10% 증가'),
      hyper('이그노어 가드', '몬스터 방어율 무시 30% 추가 증가'),
      hyper('스플릿 어택', '공격 횟수 2 증가, 데미지 원래의 60%로 감소')
    ],
    {},
    { '스플릿 어택': true }
  )
  expect(sheet.hypers[0].valid).toBe(false)
  expect(sheet.rows[0]).toMatchObject({
    ignore: 44,
    damage: 0,
    phases: [{ finalDamage: 60, finalHits: 4 }]
  })
})
it('30ms 올림, 공속 고정, 버프, 예외와 누락을 처리한다', () => {
  const action = { actions: [{ name: 'attack', delay: 450 }], keyDown: true }
  const input = { action, formulas: {}, value: () => undefined }
  expect(attackDelay(450)).toBe(360)
  expect(attackDelay(660)).toBe(510)
  expect(delays(input, { fixedSpeed: true }).full).toBe(450)
  expect(delays(input, undefined, true).full).toBe(450)
  expect(delays(input, { delayOverride: 570 }).full).toBe(570)
  expect(delays({ ...input, action: undefined }, { delayOverride: 570 }).full).toBeUndefined()
})

it('6차와 강화 코어의 선택 레벨을 각각 적용한다', () => {
  const sixth = {
    ...skill('1141000', '레이징 블로우 VI', '100% 데미지로 2번, #x%의 데미지로 4번', {
      x: '421+10*x'
    }),
    stage: 6
  }
  const fifth = { ...skill('400041040', '마크 오브 팬텀', '935%의 데미지로 6번'), stage: 5 }
  const core = {
    ...skill('500004094', '마크 오브 팬텀 강화', '마크 오브 팬텀의 최종 데미지 #damR_6th% 증가', {
      damR_6th: '10+x'
    }),
    stage: 6,
    jobId: '50000'
  }
  const { rows } = attackSheet([sixth, fifth, core], { '1141000': 9, '500004094': 5 })
  expect(rows[0].phases[0].finalDamage).toBe(511)
  expect(rows[1].coreBonus).toBe(15)
  expect(attackSheet([sixth], { '1141000': 0 }).rows[0].phases[0].finalDamage).toBe(0)
})

it('쿼드러플 스로우는 액션에서 캔슬을 차감한 뒤 공속을 적용한다', () => {
  const target = {
    ...skill('4121013', '쿼드러플 스로우', '541% 데미지로 4번', { cancelableTime: '210' }),
    action: { actions: [{ name: 'quadrupleThrow', delay: 660 }], keyDown: false }
  }
  expect(attackSheet([target]).rows[0].delay).toMatchObject({
    source: '액션',
    initial: 660,
    cancel: 210,
    base: 450,
    full: 360
  })
})

it('attackDelay를 액션보다 우선하고 두 수식을 선택 레벨로 다시 계산한다', () => {
  const target = {
    ...skill('1', '별', '100% 데미지로 2번', { attackDelay: '400+10*x', cancelableTime: '5*x' }),
    stage: 6,
    action: { actions: [{ name: 'a', delay: 660 }], keyDown: false }
  }
  // attackDelay에는 캔슬을 빼지 않는다.
  expect(attackSheet([target], { '1': 10 }).rows[0].delay).toMatchObject({
    source: 'attackDelay',
    initial: 500,
    hasCancel: false,
    base: 500,
    full: 390
  })
  expect(attackSheet([{ ...target, action: undefined }]).rows[0].delay).toMatchObject({
    initial: 700,
    base: 700,
    full: 540
  })
})

it('음수 차감은 검토 대상으로 남기고 공속을 계산하지 않는다', () => {
  const target = {
    ...skill('151101001', '별', '100% 데미지로 2번', { cancelableTime: '360' }),
    action: { actions: [{ name: 'a', delay: 100 }], keyDown: false }
  }
  expect(attackSheet([target]).rows[0]).toMatchObject({
    needsReview: true,
    delay: { deducted: -260, base: undefined, full: undefined }
  })
})

it('6차 강화판은 원래 스킬의 하이퍼 패시브를 이어받는다', () => {
  const sixth = { ...skill('9', '레이징 블로우 VI', '#x%의 데미지로 4번', { x: '721' }), stage: 6 }
  const hyper = {
    ...skill('1120051', '레이징 블로우-보너스 어택', '공격 횟수 #attackCount 증가', {
      attackCount: '1'
    }),
    hyper: 1
  }
  const { rows } = attackSheet([sixth, hyper])
  expect(rows[0].phases[0].finalHits).toBe(5)
})

it('대상 수 위치와 무관하게 공격을 추출하고 나열된 %p와 미연결 대상을 구분한다', () => {
  const base = {
    ...skill('1', '별', '100%의 데미지로 최대 #mobCount명의 적을 #attackCount번', {
      attackCount: '3'
    }),
    invisible: true
  }
  const vi = { ...skill('2', '별 VI', '200% 데미지로 최대 4명의 적에게 5번'), stage: 6 }
  const moon = skill('3', '달', '최대 4명의 적을 50% 데미지로 1번')
  const passive = skill('4', '빛', '별과 달의 데미지 20%p, 바다와 불길의 데미지 #y%p 증가', {
    y: '5'
  })
  const mastery = {
    ...skill('5', '하늘 VI', '[패시브 효과 : 별 데미지 #damPlus%p 증가]', { damPlus: '10' }),
    stage: 6
  }
  const sheet = attackSheet([base, vi, moon, passive, mastery])
  expect(sheet.rows.map((r) => [r.phases[0].finalDamage, r.phases[0].finalHits])).toEqual([
    [120, 3],
    [210, 5],
    [70, 1]
  ])
  expect(sheet.unlinked).toMatchObject([
    { target: '바다', amount: 5 },
    { target: '불길', amount: 5 }
  ])
})

it('5차 코어의 레벨을 공유하고 원본과 VI의 최종뎀·방무·보공을 계산한다', () => {
  const skills = ['별', '별 VI', '달'].map((name) => ({
    ...skill(name, name, '100% 데미지로 1번', { ignoreMobpdpR: '20' }),
    stage: name.endsWith('VI') ? 6 : 4
  }))
  const cores = ['별/불길', '달'].map((name) => ({
    ...skill(name + ' 강화', name + ' 강화', name + '의 최종 데미지 #damR_5th% 증가', {
      damR_5th: '2*x',
      ignoreMobpdpR: 'log40(x)*20',
      bdR: '10'
    }),
    stage: 5,
    jobId: '40000',
    fifthCore: { id: '별 강화', name: '별/달 강화' }
  }))
  const input = [...skills, ...cores]
  const sheet = attackSheet(input)
  expect(sheet.fifthEnhancements).toHaveLength(1)
  for (const row of sheet.rows)
    expect(row).toMatchObject({ fifthFactor: 2.2, ignore: 36, boss: 10 })
  for (const row of attackSheet(input, { '별 강화': 0 }).rows)
    expect(row).toMatchObject({ fifthFactor: 1, ignore: 20, boss: 0 })
})

it('하이퍼 설명에 나열된 원본과 VI에만 적용한다', () => {
  const skills = ['망혼강림 VI', '절기 : 열지', '절기 : 망탄 VI'].map((name) =>
    skill(name, name, '100% 데미지로 1번')
  )
  const hyper = {
    ...skill('4', '망혼강림-보너스 어택', '공격 횟수 1 증가'),
    hyper: 1,
    skillDesc: '절기 : 열지, 절기 : 망탄의 공격 횟수를 증가시킨다.'
  }
  expect(attackSheet([...skills, hyper]).rows.map((r) => r.phases[0].finalHits)).toEqual([1, 2, 2])
})

it('차수와 코어 종류에 따라 공속을 고정하고 기본 보공과 구버전 사본을 구분한다', () => {
  const skills = ['1', '1141500', '1141502', '3141503', '3141504'].map((skillId) => ({
    ...skill(skillId, skillId, '100% 데미지로 1번', {
      attackDelay: '600',
      bdR: '60',
      dummyStr7: '40'
    }),
    stage: skillId === '1' ? 5 : 6
  }))
  expect(attackSheet(skills).rows.map((r) => [r.kind, r.delay.full, r.boss])).toEqual([
    [undefined, 600, 60],
    ['origin', 600, 60],
    ['ascent', 600, 60],
    ['ascent', 600, 60]
  ])
})

it('발당 공격과 확률 공격, 줄을 이은 총 횟수와 검격을 계산한다', () => {
  const phases = extractPhases(
    '발 당 #damage% 데미지, 30% 확률로 220%의 데미지로 최대 2명의 적을 공격\n100% 데미지로 4번 공격\n너울 총 15번 발생\n100% 데미지로 3번 공격하는 검격 3개씩 발생, 검격은 최대 12회까지 발생\n100% 데미지로 2번 공격, 한명의 적에게는 최대 20번까지만 공격 발생',
    new Map([
      ['damage', '150'],
      ['attackCount', '2']
    ]),
    1
  )
  expect(phases.map((p) => [p.damage.value, p.hits.value, p.casts.value])).toEqual([
    [150, 2, 1],
    [220, 1, 1],
    [100, 4, 15],
    [100, 3, 36],
    [100, 2, 20]
  ])
})

it('대상별 보정을 페이즈와 외부 의존성에 적용한다', () => {
  const skills = [
    skill(
      '1',
      '산 꼬마',
      '100% 데미지로 1번, 보스 몬스터 공격 시 데미지 10%p 증가\n200% 데미지로 2번, 일반 몬스터 공격 시 데미지 20%p 증가'
    ),
    skill('2', '풍수지리', '산 꼬마의 보스 몬스터 공격 시 데미지 45%p 증가')
  ]
  expect(attackSheet(skills).rows[0].phases.map((p) => p.finalDamage)).toEqual([155, 245])
  expect(
    attackSheet(skills, {}, {}, { target: 'normal' }).rows[0].phases.map((p) => p.finalDamage)
  ).toEqual([100, 220])
})
