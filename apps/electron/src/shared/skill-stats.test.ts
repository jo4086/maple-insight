import { expect, it } from 'vitest'

import { extractStats, isUpgrade, overwrittenStats, passiveTotals, skillType } from './skill-stats'

// production 1.2.422 ms_skillH, ms_skillCommon, ms_skill.maxLevel
it('1100013 콤보 어택', () => {
  const pieces = extractStats(
    '공격할 때마다 #prop%의 확률로 콤보 카운트 누적\\n콤보 카운터 당 공격력 #y 증가, 최대 콤보 카운트 #x',
    new Map(Object.entries({ x: '5', prop: '40', maxLevel: '1', y: '2' })),
    1
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['attack-power', 2, '스택']
  ])
})
it('1101006 스피릿 블레이드', () => {
  const pieces = extractStats(
    'MP #mpCon 소비, #time초 동안 공격력 #indiePad 증가\\n피격 데미지 #indiePowerGuard% 감소 후 #y% 증폭시켜 반사',
    new Map(
      Object.entries({
        mpCon: '4+8*u(x/10)',
        indiePad: '10+x',
        time: '80+6*x',
        indiePowerGuard: '10+x',
        y: '100+20*x',
        maxLevel: '20'
      })
    ),
    20
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['attack-power', 30, '버프']
  ])
})
it('1100000 웨폰 마스터리', () => {
  const pieces = extractStats(
    '검과 도끼 숙련도 #mastery%, 공격 속도 1단계, 최종 데미지 #pdR% 증가\\n크리티컬 확률 #cr%, 데미지 #damR% 증가',
    new Map(
      Object.entries({
        mastery: '10+4*x',
        x: '24*x',
        maxLevel: '10',
        pdR: 'x',
        actionSpeed: '-1',
        cr: 'x+5',
        damR: '5'
      })
    ),
    10
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['mastery', 50, '상시'],
    ['final-damage', 10, '상시'],
    ['critical-rate', 15, '상시'],
    ['damage', 5, '상시']
  ])
})
it('1100015 웨폰 액셀레이션', () => {
  const pieces = extractStats(
    '공격 속도 2단계, 힘 #strX 증가',
    new Map(Object.entries({ maxLevel: '10', strX: '2*x' })),
    10
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['str', 20, '상시']
  ])
})
it('1100009 피지컬 트레이닝', () => {
  const pieces = extractStats(
    '영구적으로 힘 #strX, 민첩성 #dexX 증가',
    new Map(Object.entries({ strX: '6*x', dexX: '6*x', maxLevel: '5' })),
    5
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['str', 30, '상시'],
    ['dex', 30, '상시']
  ])
})
it('1110009 찬스 어택', () => {
  const pieces = extractStats(
    '자상, 행동 불가 상태의 적 공격 시 최종 데미지 #x% 증가\\n영구히 크리티컬 확률 #cr% 증가',
    new Map(Object.entries({ maxLevel: '10', damage: '105+2*x', x: '5+2*x', cr: '2*x' })),
    10
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['final-damage', 25, '조건부'],
    ['critical-rate', 20, '상시']
  ])
})
it('1121000 메이플 용사', () => {
  const pieces = extractStats(
    'MP #mpCon 소비, 메이플 월드의 여신 현신\\n[패시브 효과 : AP를 직접 투자한 모든 능력치 #basicStatUp% 증가]',
    new Map(Object.entries({ mpCon: '10+10*d(x/5)', maxLevel: '30', basicStatUp: 'u(x/2)' })),
    30
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['ap-stat-rate', 15, '상시']
  ])
})
it('색상과 키, %p, 몬스터 스탯 이름과 조건을 구분한다', () => {
  const result = extractStats(
    '#c크리티컬 확률 #cr%#, 데미지 #x%p 증가, 보스 몬스터 공격 시 데미지 #x%, 일반 몬스터 공격 시 데미지 #x%, 공격 시 최종 데미지 #x%',
    new Map([
      ['cr', 'bad'],
      ['x', '2']
    ]),
    1
  )
  expect(result.map((p) => [p.stat, p.category])).toEqual([
    ['critical-rate', '상시'],
    [null, '상시'],
    ['boss-damage', '상시'],
    ['normal-damage', '상시'],
    ['final-damage', '조건부']
  ])
  expect(result[0]).toMatchObject({ key: 'cr', formula: 'bad', value: null })
})
it('1000009 워리어 마스터리: 레벨당 값은 스택이 아니라 확인 필요', () => {
  const pieces = extractStats(
    '이동속도 #psdSpeed, 점프력 #psdJump, 최대 이동속도 #speedMax, 레벨당 최대 HP #lv2mhp, 스탠스 확률 #stanceProp% 증가\\n레벨당 최대 HP 증가 효과는 300레벨까지 적용',
    new Map(
      Object.entries({
        maxLevel: '20',
        stanceProp: 'x*2',
        psdJump: 'x/2',
        psdSpeed: '2+x',
        lv2mhp: 'x',
        speedMax: 'x'
      })
    ),
    20
  )
  expect(pieces.filter((p) => p.stat).map((p) => [p.stat, p.value, p.category])).toEqual([
    ['max-hp', 20, '확인 필요']
  ])
})
it('코스트로 액티브 · 패시브 · 혼합을 나누고 공격 스킬 문장 안의 스탯은 스킬 종속', () => {
  const incising = {
    h: 'MP #mpCon 소비, #mobCount명의 적에게 #damage%의 데미지로 #attackCount번 공격, 일반 몬스터 공격 시 데미지 #nbdR% 증가',
    common: new Map(
      Object.entries({
        maxLevel: '30',
        mpCon: '30+2*d(x/8)',
        damage: '310+3*x',
        mobCount: '8',
        attackCount: '4',
        nbdR: '50'
      })
    )
  }
  expect(skillType(incising.h, incising.common)).toEqual({ type: '액티브', attack: true })
  expect(
    extractStats(incising.h, incising.common, 30)
      .filter((p) => p.stat)
      .map((p) => [p.stat, p.value, p.category])
  ).toEqual([['normal-damage', 50, '스킬 종속']])
  // 크루얼 스탭(4221017): 공격 + [패시브 효과 : 최종 데미지] → 혼합
  const cruel = {
    h: 'MP #mpCon 소비, 최대 #mobCount명의 적을 #damage%의 데미지로 #attackCount번 공격\\n[패시브 효과 : 최종 데미지 #pdR% 증가]',
    common: new Map(
      Object.entries({
        maxLevel: '30',
        mpCon: '20+2*u(x/3)',
        mobCount: '8',
        damage: '190+2*x',
        attackCount: '6',
        pdR: '2+2*d(x/3)',
        x: '50'
      })
    )
  }
  expect(skillType(cruel.h, cruel.common)).toEqual({ type: '혼합', attack: true })
  expect(
    extractStats(cruel.h, cruel.common, 30)
      .filter((p) => p.stat)
      .map((p) => [p.stat, p.value, p.category])
  ).toEqual([['final-damage', 22, '상시']])
  // 웨폰 마스터리: 코스트 없음 → 패시브
  expect(skillType('최종 데미지 #pdR% 증가', new Map([['pdR', 'x']]))).toEqual({
    type: '패시브',
    attack: false
  })
})
it('상시 합계: 최종 데미지와 방무는 스킬끼리 곱, 숙련도는 최대, 나머지는 합', () => {
  const piece = (stat: string, value: number, category = '상시') =>
    ({ text: '', phrase: '', key: '', formula: '', value, category, stat }) as never
  const totals = passiveTotals([
    {
      type: '패시브',
      attack: false,
      pieces: [piece('final-damage', 10), piece('str', 30), piece('mastery', 50)]
    },
    { type: '패시브', attack: false, pieces: [piece('final-damage', 25), piece('str', 20)] },
    { type: '혼합', attack: true, pieces: [piece('final-damage', 22), piece('mastery', 70)] },
    { type: '패시브', attack: false, pieces: [piece('ignore-defense', 20)] },
    { type: '패시브', attack: false, pieces: [piece('ignore-defense', 50)] },
    // 상시가 아닌 값은 넣지 않는다
    { type: '액티브', attack: false, pieces: [piece('str', 999, '버프')] },
    { type: '액티브', attack: true, pieces: [piece('final-damage', 25, '조건부')] }
  ])
  expect(totals).toEqual({
    str: 50,
    mastery: 70,
    'final-damage': 67.75, // 1.1 × 1.25 × 1.22 − 1
    'ignore-defense': 60 // 1 − 0.8 × 0.5
  })
})
it('상위 단계(Ⅱ)가 하위 스킬의 같은 스탯을 덮어쓴다', () => {
  const piece = (stat: string, value: number) =>
    ({ text: '', phrase: '', key: '', formula: '', value, category: '상시', stat }) as never
  expect(isUpgrade('콤비네이션 트레이닝', '콤비네이션 트레이닝Ⅱ')).toBe(true)
  expect(isUpgrade('인새니티 I', '인새니티 II')).toBe(true)
  expect(isUpgrade('블레스 마크', '블레스 마크 숙련')).toBe(false)
  const skills = [
    {
      skillId: 'a',
      skillName: '콤비네이션 트레이닝',
      reqSkill: null,
      type: '패시브' as const,
      attack: false,
      pieces: [piece('final-damage', 10), piece('attack-power-rate', 10)]
    },
    {
      skillId: 'b',
      skillName: '콤비네이션 트레이닝Ⅱ',
      reqSkill: 'a',
      type: '패시브' as const,
      attack: false,
      pieces: [piece('final-damage', 23), piece('attack-power', 20)]
    },
    {
      skillId: 'c',
      skillName: '다른 패시브',
      reqSkill: null,
      type: '패시브' as const,
      attack: false,
      pieces: [piece('final-damage', 10)]
    }
  ]
  const gone = overwrittenStats(skills)
  expect([...(gone.get('a') ?? [])]).toEqual(['final-damage'])
  expect(passiveTotals(skills, gone)).toEqual({
    'final-damage': 35.3, // 1.23 × 1.10 − 1 (3차 10%는 덮어씀)
    'attack-power-rate': 10,
    'attack-power': 20
  })
})
