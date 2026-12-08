import type { CharacterSetEffect } from '@maple/contracts';

import { cn } from '@/shared/lib/cn';

export const SetEffectList = ({ setEffect, className }: { setEffect: CharacterSetEffect; className?: string }) => {
  if (setEffect.setEffects.length === 0) return <p className="muted-text">적용 중인 세트 효과가 없습니다.</p>;

  return (
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2', className)}>
      {setEffect.setEffects.map((set) => (
        <li key={set.setName} className="rounded-lg border border-app-border bg-app-surface-2/60 p-3">
          <p className="flex items-center justify-between gap-2">
            <span className="truncate font-bold">{set.setName}</span>
            <span className="chip shrink-0 font-mono">{set.equippedSetCount}세트</span>
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {set.equippedSetInfo.map((option) => (
              <li key={option.setCount} className="text-caption text-app-muted">
                <span className="mr-1.5 font-mono text-app-accent">{option.setCount}</span>
                {option.setOption.replaceAll(/\s{2,}/g, ' ')}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
};
