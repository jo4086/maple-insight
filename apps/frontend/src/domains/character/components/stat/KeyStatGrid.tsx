import type { CharacterStat } from '@maple/contracts';

import { formatStatValue, getKeyStats } from '../../model/stat';

import { cn } from '@/shared/lib/cn';

export const KeyStatGrid = ({ stat, className }: { stat: CharacterStat; className?: string }) => {
  const keyStats = getKeyStats(stat);

  return (
    <dl className={cn('grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-2', className)}>
      {keyStats.map((item) => (
        <div key={item.statName} className="rounded-lg border border-app-border bg-app-surface-2/70 px-3 py-2">
          <dt className="truncate text-caption text-app-muted">{item.statName}</dt>
          <dd className="mt-0.5 font-mono text-lg font-bold tabular-nums">{formatStatValue(item)}</dd>
        </div>
      ))}
    </dl>
  );
};
