import type { CharacterSymbol, SymbolOption } from '@maple/contracts';

import { cn } from '@/shared/lib/cn';

/** `아케인심볼 : 소멸의 여로` → `소멸의 여로` */
function getRegionName(symbol: SymbolOption): string {
  return symbol.name.split(':').at(-1)?.trim() ?? symbol.name;
}

function getGrowthRate(symbol: SymbolOption): number | null {
  if (symbol.requireGrowthCount <= 0) return null;

  return Math.min(100, (symbol.growthCount / symbol.requireGrowthCount) * 100);
}

const SymbolCard = ({ symbol }: { symbol: SymbolOption }) => {
  const growthRate = getGrowthRate(symbol);

  return (
    <li className="flex items-center gap-3 rounded-lg border border-app-border bg-app-surface-2/60 p-2.5">
      <img src={symbol.icon} alt="" referrerPolicy="no-referrer" className="no-drag pixelated size-9 shrink-0 object-contain" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium">{getRegionName(symbol)}</p>
        <p className="font-mono text-caption text-app-muted">
          Lv.{symbol.level} · 포스 {symbol.force}
        </p>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-app-bg">
          <div
            className={cn('h-full rounded-full', growthRate === null ? 'w-full bg-app-success' : 'bg-app-info')}
            style={growthRate === null ? undefined : { width: `${growthRate}%` }}
          />
        </div>
      </div>
    </li>
  );
};

export const SymbolList = ({ symbol, className }: { symbol: CharacterSymbol; className?: string }) => {
  const groups = [
    { title: '아케인심볼', items: symbol.symbols.filter((item) => item.name.startsWith('아케인')) },
    { title: '어센틱심볼', items: symbol.symbols.filter((item) => !item.name.startsWith('아케인')) },
  ].filter((group) => group.items.length > 0);

  if (groups.length === 0) return <p className="muted-text">장착한 심볼이 없습니다.</p>;

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {groups.map((group) => (
        <section key={group.title}>
          <h3 className="mb-2 text-caption font-bold text-app-muted">
            {group.title} · 포스 {group.items.reduce((sum, item) => sum + item.force, 0)}
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2">
            {group.items.map((item) => (
              <SymbolCard key={item.name} symbol={item} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};
