import type { CharacterStat } from '@maple/contracts';

import { formatStatValue, getDetailStats } from '../../model/stat';

import { cn } from '@/shared/lib/cn';

export const StatList = ({ stat, className }: { stat: CharacterStat; className?: string }) => {
  return (
    <dl className={cn('grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-4', className)}>
      {getDetailStats(stat).map((item) => (
        <div key={item.statName} className="stat-row">
          <dt className="stat-label">{item.statName}</dt>
          <dd className="stat-value">{formatStatValue(item)}</dd>
        </div>
      ))}
    </dl>
  );
};
