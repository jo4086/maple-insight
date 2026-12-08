import { useState } from 'react';

import { ItemTooltip } from '../components/equipment/item-tooltip/ItemTooltip';
import { CharacterProfile } from '../components/profile/CharacterProfile';
import { CharacterSectionContent } from '../components/section/CharacterSectionContent';
import { CHARACTER_SECTIONS, getSectionMeta } from '../components/section/sectionMeta';
import { KeyStatGrid } from '../components/stat/KeyStatGrid';
import { getCombatPower } from '../model/stat';
import type { CharacterSectionId } from '../model/types';

import type { CharacterLayoutProps } from './types';

import { cn } from '@/shared/lib/cn';
import { BrandLink } from '@/shared/ui/BrandLink';

/**
 * 3분할 작업대형: 왼쪽은 캐릭터와 메뉴, 가운데는 선택한 영역, 오른쪽은 선택한 장비의 상세입니다.
 * 각 열이 따로 스크롤되어 이후 장비 교체 비교 같은 도구를 붙이기 쉬운 구조입니다.
 */
export const WorkspaceLayout = ({ data, selection, toolbar }: CharacterLayoutProps) => {
  const [activeSection, setActiveSection] = useState<CharacterSectionId>('equipment');
  const activeMeta = getSectionMeta(activeSection);

  return (
    <div className="flex min-h-dvh flex-col xl:h-dvh">
      <header className="flex min-h-header flex-wrap py-2 shrink-0 items-center gap-4 border-b border-app-border bg-app-header px-4">
        <BrandLink />
        {toolbar}
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)_24rem]">
        <aside className="flex flex-col gap-5 border-app-border bg-app-sidebar p-4 md:overflow-y-auto md:border-r">
          <CharacterProfile basic={data.basic} combatPower={getCombatPower(data.stat)} variant="card" />

          <nav aria-label="영역 선택">
            <ul className="flex flex-col gap-1">
              {CHARACTER_SECTIONS.map((section) => (
                <li key={section.id}>
                  <button
                    type="button"
                    onClick={() => setActiveSection(section.id)}
                    aria-current={section.id === activeSection ? 'page' : undefined}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-body transition-colors',
                      section.id === activeSection ? 'bg-app-accent-bg text-app-accent' : 'text-app-muted hover:bg-app-surface-hover hover:text-app-text',
                    )}
                  >
                    <section.icon className="size-4" aria-hidden="true" />
                    {section.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <main className="min-w-0 p-4 md:overflow-y-auto md:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-page-title font-bold">
            <activeMeta.icon className="size-5 text-app-accent" aria-hidden="true" />
            {activeMeta.label}
          </h2>
          <div className={cn(activeSection === 'equipment' && 'flex justify-center [&>div]:max-w-[44rem]')}>
            <CharacterSectionContent id={activeSection} data={data} selection={selection} />
          </div>
        </main>

        <aside
          className="flex flex-col gap-4 border-app-border bg-app-surface/40 p-4 md:col-span-2 md:border-t xl:col-span-1 xl:overflow-y-auto xl:border-t-0 xl:border-l"
          aria-label="상세 정보"
        >
          <section>
            <h2 className="eyebrow mb-2">선택한 장비</h2>
            {selection.selectedItem ? <ItemTooltip item={selection.selectedItem} className="max-w-none" /> : <p className="muted-text">장비창에서 장비를 선택하세요.</p>}
          </section>
          <section>
            <h2 className="eyebrow mb-2">핵심 능력치</h2>
            <KeyStatGrid stat={data.stat} />
          </section>
        </aside>
      </div>
    </div>
  );
};
