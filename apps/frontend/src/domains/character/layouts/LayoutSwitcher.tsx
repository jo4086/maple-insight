import { LAYOUT_VARIANTS, type LayoutVariant } from './layoutVariants';

import { cn } from '@/shared/lib/cn';

type LayoutSwitcherProps = {
  value: LayoutVariant;
  onChange: (value: LayoutVariant) => void;
};

/** 테스트용으로 세 레이아웃을 바로 바꿔 볼 수 있는 전환 버튼입니다. */
export const LayoutSwitcher = ({ value, onChange }: LayoutSwitcherProps) => {
  return (
    <div className="flex shrink-0 rounded-lg border border-app-border bg-app-input p-0.5" role="radiogroup" aria-label="화면 배치">
      {LAYOUT_VARIANTS.map((variant) => (
        <button
          key={variant.id}
          type="button"
          role="radio"
          aria-checked={variant.id === value}
          onClick={() => onChange(variant.id)}
          className={cn(
            'rounded-md px-3 py-1 text-caption font-medium whitespace-nowrap transition-colors',
            variant.id === value ? 'bg-app-accent text-app-accent-contrast' : 'text-app-muted hover:text-app-text',
          )}
        >
          {variant.label}
        </button>
      ))}
    </div>
  );
};
