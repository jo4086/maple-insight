import { GRADE_META, type GradeKey } from '../../model/grade';

import { cn } from '@/shared/lib/cn';

type EquipmentSlotProps = {
  label: string;
  icon?: string;
  grade: GradeKey | null;
  isSelected?: boolean;
  onSelect?: () => void;
};

export const EquipmentSlot = ({ label, icon, grade, isSelected = false, onSelect }: EquipmentSlotProps) => {
  const borderClass = grade ? GRADE_META[grade].borderClass : 'border-app-border';

  if (!icon) {
    return <div className="size-full rounded-md border border-dashed border-app-border/70 bg-app-surface-2/40" title={`${label} (비어 있음)`} />;
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!onSelect}
      title={label}
      aria-label={label}
      aria-pressed={isSelected}
      className={cn(
        'flex size-full items-center justify-center rounded-md border-2 bg-black/30 transition',
        borderClass,
        onSelect && 'hover:brightness-125',
        isSelected && 'ring-2 ring-app-accent ring-offset-1 ring-offset-app-surface',
      )}
    >
      <img className="no-drag max-h-[70%] max-w-[70%] object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]" src={icon} alt="" referrerPolicy="no-referrer" />
    </button>
  );
};
