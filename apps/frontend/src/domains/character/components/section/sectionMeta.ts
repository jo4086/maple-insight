import type { IconType } from 'react-icons';
import { FiAward, FiBarChart2, FiCpu, FiLayers, FiShield, FiSun, FiTrendingUp } from 'react-icons/fi';

import type { CharacterSectionId } from '../../model/types';

export interface CharacterSectionMeta {
  id: CharacterSectionId;
  label: string;
  icon: IconType;
}

export const CHARACTER_SECTIONS: readonly CharacterSectionMeta[] = [
  { id: 'equipment', label: '장비', icon: FiShield },
  { id: 'stat', label: '능력치', icon: FiBarChart2 },
  { id: 'hyper-stat', label: '하이퍼 스탯', icon: FiTrendingUp },
  { id: 'ability', label: '어빌리티', icon: FiAward },
  { id: 'symbol', label: '심볼', icon: FiSun },
  { id: 'set-effect', label: '세트 효과', icon: FiLayers },
  { id: 'hexa', label: 'HEXA 코어', icon: FiCpu },
];

export function getSectionMeta(id: CharacterSectionId): CharacterSectionMeta {
  return CHARACTER_SECTIONS.find((section) => section.id === id) ?? CHARACTER_SECTIONS[0];
}
