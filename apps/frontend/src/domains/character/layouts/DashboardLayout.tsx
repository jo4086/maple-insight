import type { ReactNode } from 'react';

import { ItemTooltip } from '../components/equipment/item-tooltip/ItemTooltip';
import { CharacterProfile } from '../components/profile/CharacterProfile';
import { CharacterSectionContent } from '../components/section/CharacterSectionContent';
import { getSectionMeta, CHARACTER_SECTIONS } from '../components/section/sectionMeta';
import { KeyStatGrid } from '../components/stat/KeyStatGrid';
import { getCombatPower } from '../model/stat';
import type { CharacterSectionId } from '../model/types';

import type { CharacterLayoutProps } from './types';

import { cn } from '@/shared/lib/cn';
import { BrandLink } from '@/shared/ui/BrandLink';
import { Panel } from '@/shared/ui/Panel';

const SectionPanel = ({ id, className, children }: { id: CharacterSectionId; className?: string; children: ReactNode }) => {
  const meta = getSectionMeta(id);

  return (
    <div id={`section-${id}`} className={cn('scroll-mt-[calc(var(--spacing-header)+1rem)]', className)}>
      <Panel
        className="h-full"
        title={
          <span className="flex items-center gap-2">
            <meta.icon className="size-4 text-app-accent" aria-hidden="true" />
            {meta.label}
          </span>
        }
      >
        {children}
      </Panel>
    </div>
  );
};

/**
 * 대시보드형: 좌측 아이콘 레일 + 상단 고정 바 + 12열 카드 격자.
 * 화면이 넓어질수록 카드가 옆으로 늘어나 한 화면에 더 많은 정보를 보여줍니다.
 */
export const DashboardLayout = ({ data, selection, toolbar }: CharacterLayoutProps) => {
  const sectionProps = { data, selection };

  return (
    <div className="flex min-h-dvh">
      <nav className="sticky top-0 hidden h-dvh w-rail shrink-0 flex-col items-center gap-2 border-r border-app-border bg-app-sidebar py-3 md:flex" aria-label="섹션 이동">
        <BrandLink compact className="mb-3" />
        {CHARACTER_SECTIONS.map((section) => (
          <a key={section.id} href={`#section-${section.id}`} className="icon-button" title={section.label} aria-label={section.label}>
            <section.icon className="size-5" />
          </a>
        ))}
      </nav>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex min-h-header flex-wrap py-2 items-center gap-4 border-b border-app-border bg-app-header px-4 backdrop-blur md:px-6">
          <BrandLink className="md:hidden" compact />
          <p className="eyebrow hidden lg:block">Character Dashboard</p>
          {toolbar}
        </header>

        <main className="grid grid-cols-12 gap-4 p-4 md:p-6">
          <section className="panel col-span-12 gap-4 p-4 2xl:flex-row 2xl:items-center" aria-label="캐릭터 요약">
            <CharacterProfile basic={data.basic} combatPower={getCombatPower(data.stat)} className="2xl:w-[38rem] 2xl:shrink-0" />
            <KeyStatGrid stat={data.stat} className="flex-1" />
          </section>

          <SectionPanel id="equipment" className="col-span-12 xl:col-span-7 2xl:col-span-5">
            <div className="flex flex-wrap items-start justify-center gap-4">
              <CharacterSectionContent id="equipment" {...sectionProps} />
              {selection.selectedItem && <ItemTooltip item={selection.selectedItem} />}
            </div>
          </SectionPanel>

          <SectionPanel id="stat" className="col-span-12 xl:col-span-5 2xl:col-span-4">
            <CharacterSectionContent id="stat" {...sectionProps} />
          </SectionPanel>

          <div className="col-span-12 grid gap-4 md:grid-cols-2 2xl:col-span-3 2xl:grid-cols-1">
            <SectionPanel id="hyper-stat">
              <CharacterSectionContent id="hyper-stat" {...sectionProps} />
            </SectionPanel>
            <SectionPanel id="ability">
              <CharacterSectionContent id="ability" {...sectionProps} />
            </SectionPanel>
          </div>

          <SectionPanel id="symbol" className="col-span-12 2xl:col-span-6">
            <CharacterSectionContent id="symbol" {...sectionProps} />
          </SectionPanel>

          <SectionPanel id="set-effect" className="col-span-12 2xl:col-span-6">
            <CharacterSectionContent id="set-effect" {...sectionProps} />
          </SectionPanel>

          <SectionPanel id="hexa" className="col-span-12">
            <CharacterSectionContent id="hexa" {...sectionProps} />
          </SectionPanel>
        </main>
      </div>
    </div>
  );
};
