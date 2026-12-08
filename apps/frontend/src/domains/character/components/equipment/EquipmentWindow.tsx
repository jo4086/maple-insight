import type { EquipmentSelection } from '../../hooks/useEquipmentSelection';
import { indexItemsBySlot, normalizeEquipmentSlot } from '../../model/equipment';
import { CHARACTER_PREVIEW_CELL, EQUIPMENT_SLOT_CELLS, PRESET_BUTTON_START_COL, toGridArea } from '../../model/equipmentLayout';
import { getHigherGrade } from '../../model/grade';

import { EquipmentSlot } from './EquipmentSlot';

import { cn } from '@/shared/lib/cn';

type EquipmentWindowProps = {
  characterImage: string;
  selection: EquipmentSelection;
  className?: string;
};

export const EquipmentWindow = ({ characterImage, selection, className }: EquipmentWindowProps) => {
  const { preset, presets, presetNo, selectedItem, selectItem, selectPreset } = selection;
  const itemsBySlot = indexItemsBySlot(preset?.items ?? []);

  return (
    <div className={cn('grid aspect-[7/6] w-full max-w-[420px] grid-cols-7 grid-rows-6 gap-1', className)}>
      <div className="overflow-hidden rounded-md border border-app-border bg-gradient-to-b from-app-surface-2 to-app-bg" style={toGridArea(CHARACTER_PREVIEW_CELL)}>
        {characterImage && <img src={characterImage} alt="캐릭터 외형" className="no-drag pixelated size-full scale-150 object-contain" referrerPolicy="no-referrer" />}
      </div>

      {EQUIPMENT_SLOT_CELLS.map((cell) => {
        const item = itemsBySlot.get(normalizeEquipmentSlot(cell.slot));
        const icon = cell.slot === '안드로이드' ? (preset?.android?.icon ?? item?.icon) : item?.icon;

        return (
          <div key={cell.slot} style={toGridArea(cell)}>
            <EquipmentSlot
              label={item ? `${cell.slot} · ${item.name}` : cell.slot}
              icon={icon}
              grade={item ? getHigherGrade(item.potential.grade, item.additional.grade) : null}
              isSelected={Boolean(item) && item === selectedItem}
              onSelect={item ? () => selectItem(item) : undefined}
            />
          </div>
        );
      })}

      <div
        className="flex items-center justify-center gap-1"
        style={{ gridColumn: `${PRESET_BUTTON_START_COL} / span 3`, gridRow: '6 / span 1' }}
        role="group"
        aria-label="장비 프리셋"
      >
        {presets.map((item) => (
          <button
            key={item.no}
            type="button"
            onClick={() => selectPreset(item.no)}
            aria-pressed={item.no === presetNo}
            className={cn(
              'flex size-7 items-center justify-center rounded-md border font-mono text-caption font-bold transition',
              item.no === presetNo ? 'border-app-accent-border bg-app-accent-bg text-app-accent' : 'border-app-border bg-app-surface-2 text-app-muted hover:text-app-text',
            )}
          >
            {item.no}
          </button>
        ))}
      </div>
    </div>
  );
};
