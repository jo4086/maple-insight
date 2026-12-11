import type { FinalClassNameKey } from './index';

export const jobRaceLabels = {
  human: '인간',
  generoid: '제네로이드',
  spirit: '정령',
  elf: '엘프',
  unknown: '불명',
  'half-demon': '혼혈 마족',
  nova: '노바',
  transcendent: '초월자',
  'high-lef': '하이레프',
  'wooden-lef': '우든레프',
  'half-specter': '하프 스펙터',
  'rabbit-anima': '토끼 아니마',
  'sheep-anima': '양 아니마',
  'white-tiger-anima': '백호 아니마',
} as const;

export type JobRaceKey = keyof typeof jobRaceLabels;

const raceOverrides: Partial<Record<FinalClassNameKey, JobRaceKey>> = {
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
  hoyoung: 'white-tiger-anima',
};

export function getFinalClassRaceKey(key: FinalClassNameKey): JobRaceKey {
  return raceOverrides[key] ?? 'human';
}
