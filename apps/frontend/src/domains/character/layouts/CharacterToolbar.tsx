import { FiRefreshCw } from 'react-icons/fi';

import { CharacterSearchInput } from '../components/search/CharacterSearchInput';

import { LayoutSwitcher } from './LayoutSwitcher';
import type { LayoutVariant } from './layoutVariants';

import { cn } from '@/shared/lib/cn';

type CharacterToolbarProps = {
  layout: LayoutVariant;
  onLayoutChange: (layout: LayoutVariant) => void;
  onRefresh?: () => void;
  isRefreshing: boolean;
  isRefreshDisabled: boolean;
};

export const CharacterToolbar = ({ layout, onLayoutChange, onRefresh, isRefreshing, isRefreshDisabled }: CharacterToolbarProps) => {
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2">
      <CharacterSearchInput className="order-last max-w-none basis-full sm:order-none sm:max-w-xs sm:basis-auto" />
      <button
        type="button"
        onClick={onRefresh}
        disabled={!onRefresh || isRefreshDisabled}
        className="icon-button shrink-0"
        title={isRefreshDisabled && !isRefreshing ? '1분 뒤 다시 새로고침할 수 있습니다' : '새로고침'}
        aria-label="캐릭터 정보 새로고침"
      >
        <FiRefreshCw className={cn('size-4', isRefreshing && 'animate-spin')} />
      </button>
      <LayoutSwitcher value={layout} onChange={onLayoutChange} />
    </div>
  );
};
