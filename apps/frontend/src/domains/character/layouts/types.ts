import type { ReactNode } from 'react';

import type { EquipmentSelection } from '../hooks/useEquipmentSelection';
import type { CharacterResponse } from '../model/types';

/** 모든 레이아웃이 공통으로 받는 값입니다. */
export interface CharacterLayoutProps {
  data: CharacterResponse;
  selection: EquipmentSelection;
  /** 검색·새로고침·레이아웃 전환 도구 */
  toolbar: ReactNode;
}
