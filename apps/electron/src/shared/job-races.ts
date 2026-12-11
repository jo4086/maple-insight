import type { FinalClassNameKey } from '@maple/data-core'

export const builtInRaces = [
  { key: 'human', label: '인간' },
  { key: 'generoid', label: '제네로이드' },
  { key: 'spirit', label: '정령' },
  { key: 'elf', label: '엘프' },
  { key: 'unknown', label: '불명' },
  { key: 'half-demon', label: '혼혈 마족' },
  { key: 'nova', label: '노바' },
  { key: 'transcendent', label: '초월자' },
  { key: 'high-lef', label: '하이레프' },
  { key: 'wooden-lef', label: '우든레프' },
  { key: 'half-specter', label: '하프 스펙터' },
  { key: 'rabbit-anima', label: '토끼 아니마' },
  { key: 'sheep-anima', label: '양 아니마' },
  { key: 'white-tiger-anima', label: '백호 아니마' }
] as const

type BuiltInRaceKey = (typeof builtInRaces)[number]['key']

const defaultRaces: Partial<Record<FinalClassNameKey, BuiltInRaceKey>> = {
  xenon: 'generoid',
  eunwol: 'spirit',
  mercedes: 'elf',
  luminous: 'unknown',
  'demon-slayer': 'half-demon',
  'demon-avenger': 'half-demon',
  kaiser: 'nova',
  'angelic-buster': 'nova',
  cadena: 'nova',
  kain: 'nova',
  zero: 'transcendent',
  adele: 'high-lef',
  khali: 'high-lef',
  illium: 'wooden-lef',
  ark: 'half-specter',
  len: 'rabbit-anima',
  lara: 'sheep-anima',
  hoyoung: 'white-tiger-anima'
}

export function defaultRace(classKey: string): BuiltInRaceKey {
  return Object.hasOwn(defaultRaces, classKey)
    ? (defaultRaces[classKey as FinalClassNameKey] ?? 'human')
    : 'human'
}
