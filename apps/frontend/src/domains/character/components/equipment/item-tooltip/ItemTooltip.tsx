import type { ItemEquipment } from '@maple/contracts';
import type { ReactNode } from 'react';

import { ItemOptionList } from './ItemOptionList';
import { PotentialSection } from './PotentialSection';
import { StarForce } from './StarForce';

import { cn } from '@/shared/lib/cn';

/** 가위 사용 횟수가 의미 없는 값(0, 무제한 255)이면 표시하지 않습니다. */
const HIDDEN_CUTTABLE_COUNTS = new Set([0, 255]);

function isMedal(item: ItemEquipment) {
  return item.part === '훈장';
}

function getSpecialRingType(item: ItemEquipment): string | null {
  if (item.specialRingLevel <= 0) return null;

  return item.name.startsWith('컨티뉴어스 링') ? '패시브 특수 스킬 반지' : '액티브 특수 스킬 반지';
}

function getGrantedSkillNames(item: ItemEquipment): string[] {
  const skills = item.grantedSkills ?? [];

  return item.specialRingLevel > 0 ? skills.map((name) => `[특수 스킬 반지] ${name}`) : skills;
}

function getDisabledEnhancements(item: ItemEquipment): string[] {
  return [item.starforceEnabled === false ? '스타포스' : null, item.scrollUpgradeEnabled === false ? '주문서' : null, item.addOptionEnabled === false ? '추가옵션' : null].filter(
    (name): name is string => Boolean(name),
  );
}

const Divider = () => {
  return <div className="my-1.5 h-px w-full bg-black/60 shadow-[0_1px_0_rgba(255,255,255,0.12)]" />;
};

const InfoRow = ({ label, children }: { label: string; children: ReactNode }) => {
  return (
    <div className="flex gap-2">
      <span className="w-20 shrink-0 text-gray-300">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
};

const RequiredLevel = ({ baseLevel, decrease }: { baseLevel: number; decrease: number }) => {
  if (decrease <= 0) return <>Lv. {baseLevel}</>;

  return (
    <>
      Lv. {baseLevel - decrease} ({baseLevel} <span className="text-tooltip-add">- {decrease}</span>)
    </>
  );
};

const ScrollUpgrade = ({ item }: { item: ItemEquipment }) => {
  if (item.scrollUpgradeEnabled === false) return null;

  const detail = `(잔여 ${item.scrollUpgradeableCount}회, 복구 가능 ${item.scrollResilienceCount}회)`;

  if (!item.scrollFlag) {
    return <p className="text-gray-400">주문서 강화 없음 {detail}</p>;
  }

  return (
    <p>
      주문서 강화 {item.scrollUpgrade}회 {detail}
    </p>
  );
};

type ItemTooltipProps = {
  item: ItemEquipment;
  className?: string;
};

/** 게임의 장비 툴팁 구성을 따라 장비 정보를 보여줍니다. */
export const ItemTooltip = ({ item, className }: ItemTooltipProps) => {
  const medal = isMedal(item);
  const specialRingType = getSpecialRingType(item);
  const grantedSkills = getGrantedSkillNames(item);
  const disabledEnhancements = getDisabledEnhancements(item);
  const potentialEnabled = item.potentialEnabled !== false;

  return (
    <article
      className={cn(
        'w-full max-w-[340px] min-w-[280px] rounded-lg border border-tooltip-border bg-tooltip-bg p-3 text-[11.5px] leading-[1.55] text-white shadow-xl select-none',
        className,
      )}
      aria-label={`${item.name} 상세 정보`}
    >
      <header className="flex flex-col items-center gap-0.5 text-center">
        {item.starforceEnabled !== false && <StarForce starforce={item.starforce} limit={item.starforceLimit} />}
        <h3 className="mt-1 text-base leading-5 font-bold break-keep">{item.name}</h3>
        {!HIDDEN_CUTTABLE_COUNTS.has(item.cuttableCount) && <p className="text-orange-400">가위 사용 잔여 횟수 : {item.cuttableCount}</p>}
      </header>

      <Divider />

      <div className="flex gap-3">
        <div className="flex size-18 shrink-0 items-center justify-center rounded-md border border-white/40 bg-gradient-to-t from-gray-300 to-gray-500">
          <img src={item.icon} alt="" referrerPolicy="no-referrer" className="no-drag pixelated size-full object-contain p-2 drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)]" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-end gap-1">
          <div className="flex flex-wrap justify-end gap-1">
            {item.category && <span className="rounded-full border border-white/50 px-2">{item.category}</span>}
            <span className="rounded-full border border-white/50 px-2">{item.part}</span>
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-col">
        <InfoRow label="착용 직업">{item.classType}</InfoRow>
        <InfoRow label="요구 레벨">
          <RequiredLevel baseLevel={item.baseLevel} decrease={item.options.base.equipmentLevelDecrease} />
        </InfoRow>
        {specialRingType && <InfoRow label="반지 종류">{specialRingType}</InfoRow>}
      </div>

      <Divider />

      {item.setName && <InfoRow label="세트 효과">{item.setName}</InfoRow>}
      {grantedSkills.length > 0 && <InfoRow label="사용 가능 스킬">{grantedSkills.join(', ')}</InfoRow>}

      <ItemOptionList options={item.options} />

      {item.description && <p className="mt-1 whitespace-pre-line text-gray-300">{item.description}</p>}

      {medal ? (
        <p className="mt-2 text-orange-400">중복 소지 불가</p>
      ) : (
        <>
          <div className="mt-1">
            {disabledEnhancements.length > 0 && <p className="text-gray-400">{disabledEnhancements.join(', ')} 강화 불가</p>}
            <ScrollUpgrade item={item} />
          </div>

          <Divider />

          <div className="flex flex-col gap-1">
            <PotentialSection title="잠재능력" potential={item.potential} enabled={potentialEnabled} />
            <PotentialSection title="에디셔널 잠재능력" potential={item.additional} enabled={potentialEnabled} />
          </div>
        </>
      )}
    </article>
  );
};
