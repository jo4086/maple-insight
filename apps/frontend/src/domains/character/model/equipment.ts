import type { AndroidEquipment, CharacterEquipment, ItemEquipment } from '@maple/contracts';

/** 프리셋 하나에 장착된 장비입니다. */
export interface EquipmentPresetView {
  no: number;
  items: ItemEquipment[];
  android: AndroidEquipment | null;
}

/** API마다 다른 슬롯 표기(공백, `펜던트1`)를 장비창 기준으로 맞춥니다. */
export function normalizeEquipmentSlot(slot: string): string {
  const normalized = slot.replaceAll(' ', '').trim();

  return normalized === '펜던트1' ? '펜던트' : normalized;
}

export function getEquipmentPresets(equipment: CharacterEquipment): EquipmentPresetView[] {
  const presets = new Map<number, EquipmentPresetView>();

  for (const preset of equipment.presets) {
    presets.set(preset.no, { no: preset.no, items: preset.itemEquipment, android: preset.androidEquipment });
  }

  // 현재 장착 장비가 해당 프리셋의 최신 상태이므로 덮어씁니다.
  presets.set(equipment.presetNo, { no: equipment.presetNo, items: equipment.itemEquipment, android: equipment.androidEquipment });

  return [...presets.values()].sort((a, b) => a.no - b.no);
}

export function indexItemsBySlot(items: ItemEquipment[]): Map<string, ItemEquipment> {
  const bySlot = new Map<string, ItemEquipment>();

  for (const item of items) {
    bySlot.set(normalizeEquipmentSlot(item.slot), item);
  }

  return bySlot;
}

/** 처음 화면에 보여줄 장비입니다. 모자가 없으면 첫 장비를 고릅니다. */
export function getDefaultItem(items: ItemEquipment[]): ItemEquipment | null {
  return items.find((item) => normalizeEquipmentSlot(item.slot) === '모자') ?? items[0] ?? null;
}
