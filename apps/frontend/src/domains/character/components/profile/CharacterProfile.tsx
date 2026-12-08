import type { CharacterBasic } from '@maple/contracts';

import { CharacterAvatar } from './CharacterAvatar';
import { ExpBar } from './ExpBar';

import { getWorldIconPath } from '@/shared/config/worlds';
import { cn } from '@/shared/lib/cn';
import { formatKoreanUnit } from '@/shared/lib/formatNumber';

type CharacterProfileProps = {
  basic: CharacterBasic;
  combatPower: number | null;
  /** row: 가로 배치(상단 바), card: 세로 배치(사이드 패널) */
  variant?: 'row' | 'card';
  className?: string;
};

const WorldBadge = ({ worldName }: { worldName: string }) => {
  const icon = getWorldIconPath(worldName);

  return (
    <span className="inline-flex items-center gap-1.5">
      {icon && <img src={icon} alt="" className="size-4" />}
      {worldName}
    </span>
  );
};

const CombatPower = ({ value, className }: { value: number | null; className?: string }) => {
  return (
    <div className={className}>
      <p className="text-caption text-app-muted">전투력</p>
      <p className="font-mono text-xl font-bold text-app-accent tabular-nums">{value === null ? '-' : formatKoreanUnit(value)}</p>
    </div>
  );
};

export const CharacterProfile = ({ basic, combatPower, variant = 'row', className }: CharacterProfileProps) => {
  const { info } = basic;
  const meta = [info.class, info.guildName ? `길드 ${info.guildName}` : null].filter(Boolean).join(' · ');

  if (variant === 'card') {
    return (
      <div className={cn('flex flex-col items-center gap-3 text-center', className)}>
        <CharacterAvatar imageUrl={info.imageUrl} name={info.name} className="size-36" />
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold">{info.name}</h1>
          <p className="muted-text">{meta}</p>
          <p className="mt-1 flex justify-center text-caption text-app-muted">
            <WorldBadge worldName={info.worldName} />
          </p>
        </div>
        <ExpBar level={info.level} expRate={info.expRate} />
        <CombatPower value={combatPower} />
      </div>
    );
  }

  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-4', className)}>
      <CharacterAvatar imageUrl={info.imageUrl} name={info.name} className="size-16 shrink-0 sm:size-20" />
      <div className="min-w-[12rem] flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="truncate text-2xl font-bold">{info.name}</h1>
          <span className="chip">
            <WorldBadge worldName={info.worldName} />
          </span>
        </div>
        <p className="muted-text mt-0.5 truncate">{meta}</p>
        <div className="mt-2 max-w-md">
          <ExpBar level={info.level} expRate={info.expRate} />
        </div>
      </div>
      <CombatPower value={combatPower} className="w-full sm:w-auto" />
    </div>
  );
};
