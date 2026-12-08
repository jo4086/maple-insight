import { useState } from 'react';

import { ItemTooltip } from '../components/equipment/item-tooltip/ItemTooltip';
import { ExpBar } from '../components/profile/ExpBar';
import { CharacterSectionContent } from '../components/section/CharacterSectionContent';
import { CHARACTER_SECTIONS, getSectionMeta } from '../components/section/sectionMeta';
import { getCombatPower } from '../model/stat';
import type { CharacterSectionId } from '../model/types';

import type { CharacterLayoutProps } from './types';

import { getWorldIconPath } from '@/shared/config/worlds';
import { cn } from '@/shared/lib/cn';
import { formatKoreanUnit } from '@/shared/lib/formatNumber';
import { AdSlot } from '@/shared/ui/AdSlot';
import { BrandLink } from '@/shared/ui/BrandLink';

const CharacterHero = ({ data }: Pick<CharacterLayoutProps, 'data'>) => {
  const { info } = data.basic;
  const combatPower = getCombatPower(data.stat);
  const worldIcon = getWorldIconPath(info.worldName);

  return (
    <section className="relative overflow-hidden" aria-label="캐릭터 요약">
      <div className="absolute inset-0 bg-[url('/banner.png')] bg-cover bg-center opacity-30" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-r from-app-bg via-app-bg/80 to-app-bg/40" aria-hidden="true" />

      <div className="relative flex flex-wrap items-end gap-x-6 gap-y-4 px-4 pt-4 pb-6 md:px-8">
        <img
          src={info.imageUrl}
          alt={`${info.name} 캐릭터 외형`}
          referrerPolicy="no-referrer"
          className="no-drag pixelated h-32 shrink-0 object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)] sm:h-40"
        />

        <div className="min-w-[14rem] pb-1">
          <p className="flex items-center gap-1.5 text-body text-app-muted">
            {worldIcon && <img src={worldIcon} alt="" className="size-4" />}
            {info.worldName} · {info.class}
            {info.guildName && ` · 길드 ${info.guildName}`}
          </p>
          <h1 className="text-3xl font-black tracking-tight drop-shadow">{info.name}</h1>
          <div className="mt-2 max-w-xs">
            <ExpBar level={info.level} expRate={info.expRate} />
          </div>
          <p className="mt-2 text-caption text-app-muted">전투력</p>
          <p className="font-mono text-2xl font-bold text-app-accent tabular-nums">{combatPower === null ? '-' : formatKoreanUnit(combatPower)}</p>
        </div>
      </div>
    </section>
  );
};

type SectionNavProps = {
  activeId: CharacterSectionId;
  onSelect: (id: CharacterSectionId) => void;
};

const SectionRail = ({ activeId, onSelect }: SectionNavProps) => {
  return (
    <nav
      className="sticky top-0 hidden h-dvh w-rail shrink-0 flex-col items-center gap-2 border-r border-app-border bg-app-sidebar py-3 md:flex"
      aria-label="섹션 선택"
    >
      <BrandLink compact className="mb-3" />
      {CHARACTER_SECTIONS.map((section) => (
        <button
          key={section.id}
          type="button"
          onClick={() => onSelect(section.id)}
          aria-pressed={section.id === activeId}
          className={cn('icon-button', section.id === activeId && 'icon-button-active')}
          title={section.label}
          aria-label={section.label}
        >
          <section.icon className="size-5" />
        </button>
      ))}
    </nav>
  );
};

/** 레일이 없는 좁은 화면용 가로 탭입니다. */
const SectionTabs = ({ activeId, onSelect }: SectionNavProps) => {
  return (
    <nav className="flex gap-1 overflow-x-auto px-4 py-2 md:hidden" aria-label="섹션 선택">
      {CHARACTER_SECTIONS.map((section) => (
        <button
          key={section.id}
          type="button"
          onClick={() => onSelect(section.id)}
          aria-pressed={section.id === activeId}
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-caption font-medium whitespace-nowrap transition-colors',
            section.id === activeId ? 'bg-app-accent-bg text-app-accent' : 'text-app-muted hover:bg-app-surface-hover hover:text-app-text',
          )}
        >
          <section.icon className="size-3.5" aria-hidden="true" />
          {section.label}
        </button>
      ))}
    </nav>
  );
};

/**
 * 혼합형: 대시보드의 아이콘 레일·고정 헤더와 HUD의 캐릭터 히어로를 합친 단순한 화면입니다.
 * 가운데는 선택한 섹션 하나만 크게 보여 주고, 장비 섹션에서는 장비창 옆에 선택한 장비의 툴팁을 둡니다.
 * 오른쪽 열에는 광고 자리 하나만 잡아 둡니다(좁은 화면에서는 맨 아래).
 */
export const HybridLayout = ({ data, selection, toolbar }: CharacterLayoutProps) => {
  const [activeSection, setActiveSection] = useState<CharacterSectionId>('equipment');
  const activeMeta = getSectionMeta(activeSection);

  return (
    <div className="flex min-h-dvh">
      <SectionRail activeId={activeSection} onSelect={setActiveSection} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-header flex-wrap items-center gap-4 border-b border-app-border bg-app-header px-4 py-2 backdrop-blur md:px-6">
          <BrandLink className="md:hidden" compact />
          {toolbar}
        </header>

        <CharacterHero data={data} />
        <SectionTabs activeId={activeSection} onSelect={setActiveSection} />

        <div className="grid flex-1 gap-6 px-4 pb-6 md:px-8 xl:grid-cols-[minmax(0,1fr)_300px]">
          <main className="min-w-0 rounded-2xl bg-app-surface/60 p-4 md:p-6">
            <h2 className="mb-4 flex items-center gap-2 text-page-title font-bold">
              <activeMeta.icon className="size-5 text-app-accent" aria-hidden="true" />
              {activeMeta.label}
            </h2>
            {activeSection === 'equipment' ? (
              <div className="flex flex-wrap items-start gap-6">
                <div className="w-full max-w-[420px]">
                  <CharacterSectionContent id="equipment" data={data} selection={selection} />
                </div>
                {selection.selectedItem ? (
                  <ItemTooltip item={selection.selectedItem} />
                ) : (
                  <p className="muted-text self-center">장비를 선택하면 상세 정보가 나옵니다.</p>
                )}
              </div>
            ) : (
              <CharacterSectionContent id={activeSection} data={data} selection={selection} />
            )}
          </main>

          <aside className="xl:sticky xl:top-[calc(var(--spacing-header)+1.5rem)] xl:self-start" aria-label="광고">
            <AdSlot />
          </aside>
        </div>
      </div>
    </div>
  );
};
