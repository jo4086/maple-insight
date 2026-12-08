import type { ItemEquipment } from '@maple/contracts';

import { OPTION_LABELS, OPTION_ORDER, PERCENT_OPTION_KEYS } from '../../../model/itemOption';

type ItemOptionListProps = {
  options: ItemEquipment['options'];
};

/** 최종 수치 옆에 (기본 + 스타포스 + 주문서 + 추가옵션) 구성을 게임과 같은 색으로 표시합니다. */
export const ItemOptionList = ({ options }: ItemOptionListProps) => {
  const { total, base, starforce, scroll, add } = options;
  const visibleKeys = OPTION_ORDER.filter((key) => total[key] !== 0);

  if (visibleKeys.length === 0) return null;

  return (
    <ul className="flex w-full flex-col">
      {visibleKeys.map((key) => {
        const unit = PERCENT_OPTION_KEYS.has(key) ? '%' : '';
        const parts = [
          { value: starforce[key], className: 'text-tooltip-starforce' },
          { value: scroll[key], className: 'text-tooltip-scroll' },
          { value: add[key], className: 'text-tooltip-add' },
        ].filter((part) => part.value !== 0);

        return (
          <li key={key} className="flex gap-2.5">
            <span>{OPTION_LABELS[key]}</span>
            <span>
              +{total[key]}
              {unit}
              {parts.length > 0 && (
                <>
                  {' ('}
                  {base[key]}
                  {parts.map((part, index) => (
                    <span key={index} className={part.className}>
                      {' '}
                      +{part.value}
                    </span>
                  ))}
                  {')'}
                </>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
};
