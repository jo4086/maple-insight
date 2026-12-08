import type { CharacterEquipment, ItemEquipment } from '@maple/contracts';
import { useMemo, useState } from 'react';

import { getDefaultItem, getEquipmentPresets } from '../model/equipment';

/** 장비창의 프리셋 선택과 툴팁에 보여줄 장비 선택을 함께 관리합니다. */
export function useEquipmentSelection(equipment: CharacterEquipment) {
  const presets = useMemo(() => getEquipmentPresets(equipment), [equipment]);
  const [selection, setSelection] = useState<{ source: CharacterEquipment; presetNo: number; item: ItemEquipment | null } | null>(null);

  // 다른 캐릭터를 불러오면 이전 선택을 버리고 현재 프리셋부터 다시 보여줍니다.
  const current = selection?.source === equipment ? selection : null;
  const presetNo = current?.presetNo ?? equipment.presetNo;
  const preset = presets.find((item) => item.no === presetNo) ?? presets[0];
  const selectedItem = current?.item ?? getDefaultItem(preset?.items ?? []);

  const selectPreset = (no: number) => {
    const next = presets.find((item) => item.no === no);
    setSelection({ source: equipment, presetNo: no, item: getDefaultItem(next?.items ?? []) });
  };

  const selectItem = (item: ItemEquipment) => {
    setSelection({ source: equipment, presetNo, item });
  };

  return { presets, preset, presetNo, selectedItem, selectPreset, selectItem };
}

export type EquipmentSelection = ReturnType<typeof useEquipmentSelection>;
