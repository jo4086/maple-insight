import type { CharacterHexamatrix } from '@maple/contracts';

import { cn } from '@/shared/lib/cn';

const MAX_CORE_LEVEL = 30;

export const HexaCoreList = ({ hexamatrix, className }: { hexamatrix: CharacterHexamatrix; className?: string }) => {
  if (hexamatrix.hexaCores.length === 0) return <p className="muted-text">활성화한 HEXA 코어가 없습니다.</p>;

  return (
    <ul className={cn('grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-2', className)}>
      {hexamatrix.hexaCores.map((core) => (
        <li key={core.name} className="rounded-lg border border-app-border bg-app-surface-2/60 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-body font-medium">{core.name}</span>
            <span className="shrink-0 font-mono text-caption text-app-accent">Lv.{core.level}</span>
          </div>
          <p className="text-caption text-app-muted">{core.type}</p>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-app-bg">
            <div className="h-full rounded-full bg-app-accent" style={{ width: `${(Math.min(core.level, MAX_CORE_LEVEL) / MAX_CORE_LEVEL) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
};
