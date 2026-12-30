export type AttackOverride = {
  exclude?: boolean
  descriptionFrom?: string
  branch?: { use: number[]; alternate: number[] }
  fixedSpeed?: boolean
  delayOverride?: number
}

const enhanced = { use: [1], alternate: [0] }
export const attackOverrides: Partial<Record<string, AttackOverride>> = {
  '3120017': { descriptionFrom: '3101009' }, // 설명이 없는 퀴버 카트리지, 수식은 자체 common
  '3141504': { exclude: true }, // 일점 폭발은 3141503에 포함
  '1121008': { branch: enhanced }, // 레이징 블로우
  '1141000': { branch: enhanced }, // 레이징 블로우 VI
  '4341009': { delayOverride: 570 }, // 팬텀 블로우
  '61121201': { delayOverride: 570 }, // 변신 기가 슬래셔
  '61121100': { branch: enhanced, delayOverride: 570 } // 파이널 피규레이션
}
