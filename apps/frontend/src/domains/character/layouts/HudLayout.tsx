import { useState } from 'react';

import { ItemTooltip } from '../components/equipment/item-tooltip/ItemTooltip';
import { CharacterSectionContent } from '../components/section/CharacterSectionContent';
import { CHARACTER_SECTIONS, getSectionMeta } from '../components/section/sectionMeta';
import { KeyStatGrid } from '../components/stat/KeyStatGrid';
import { getCombatPower } from '../model/stat';
import type { CharacterSectionId } from '../model/types';

import type { CharacterLayoutProps } from './types';

import { getWorldIconPath } from '@/shared/config/worlds';
import { cn } from '@/shared/lib/cn';
import { formatKoreanUnit } from '@/shared/lib/formatNumber';
import { BrandLink } from '@/shared/ui/BrandLink';

/** 왼쪽 패널에서 탭으로 전환하는 섹션입니다. 장비는 오른쪽 패널에 항상 보입니다. */
const TAB_SECTIONS = CHARACTER_SECTIONS.filter((section) => section.id !== 'equipment');

/**
 * 게임 HUD형: 화면 전체를 배경으로 쓰고 가운데 캐릭터를 크게 둔 뒤,
 * 좌우에 반투명 패널을 띄웁니다. 넓은 화면(lg 이상)에서는 스크롤 없이 한 화면에 맞춥니다.
 */
export const HudLayout = ({ data, selection, toolbar }: CharacterLayoutProps) => {
  const [activeTab, setActiveTab] = useState<CharacterSectionId>('stat');
  const { info } = data.basic;
  const combatPower = getCombatPower(data.stat);
  const worldIcon = getWorldIconPath(info.worldName);
  const activeMeta = getSectionMeta(activeTab);

  return (
    <div className="relative min-h-dvh overflow-hidden lg:h-dvh">
      <div className="absolute inset-0 bg-[url('/banner.png')] bg-cover bg-center opacity-35" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-b from-app-bg/30 via-app-bg/70 to-app-bg" aria-hidden="true" />

      <div className="relative flex h-full flex-col">
        <header className="flex min-h-header flex-wrap py-2 shrink-0 items-center gap-4 px-4 md:px-6">
          <BrandLink />
          {toolbar}
        </header>

        <div className="grid min-h-0 flex-1 gap-4 px-4 pb-4 md:px-6 lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)_minmax(22rem,28rem)]">
          <aside className="glass-panel order-2 flex min-h-0 flex-col lg:order-1" aria-label={activeMeta.label}>
            <div className="flex flex-wrap gap-1 border-b border-white/10 p-2" role="tablist">
              {TAB_SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={section.id === activeTab}
                  onClick={() => setActiveTab(section.id)}
                  className={cn(
                    'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-caption font-medium transition-colors',
                    section.id === activeTab ? 'bg-app-accent-bg text-app-accent' : 'text-app-muted hover:bg-white/5 hover:text-app-text',
                  )}
                >
                  <section.icon className="size-3.5" aria-hidden="true" />
                  {section.label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <CharacterSectionContent id={activeTab} data={data} selection={selection} />
            </div>
          </aside>

          <main className="order-1 flex min-h-0 flex-col items-center justify-end gap-4 py-4 lg:order-2">
            <div className="relative flex min-h-64 w-full flex-1 items-end justify-center">
              <img
                src={info.imageUrl}
                alt={`${info.name} 캐릭터 외형`}
                referrerPolicy="no-referrer"
                className="no-drag pixelated h-full max-h-[34rem] min-h-64 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)]"
              />
            </div>

            <div className="text-center">
              <p className="flex items-center justify-center gap-1.5 text-body text-app-muted">
                {worldIcon && <img src={worldIcon} alt="" className="size-4" />}
                {info.worldName} · {info.class}
              </p>
              <h1 className="text-4xl font-black tracking-tight drop-shadow">{info.name}</h1>
              <p className="mt-1 font-mono text-body text-app-muted">
                Lv. {info.level} · 경험치 {info.expRate}%
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-app-accent">{combatPower === null ? '-' : formatKoreanUnit(combatPower)}</p>
            </div>

            <KeyStatGrid stat={data.stat} className="w-full max-w-4xl grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6" />
          </main>

          <aside className="glass-panel order-3 flex min-h-0 flex-col gap-4 overflow-y-auto p-4" aria-label="장비">
            <CharacterSectionContent id="equipment" data={data} selection={selection} />
            {selection.selectedItem && <ItemTooltip item={selection.selectedItem} className="mx-auto" />}
          </aside>
        </div>
      </div>
    </div>
  );
};
