import { cn } from '@/shared/lib/cn';

const ROW_SIZE = 15;
const GROUP_SIZE = 5;

const StarIcon = ({ isFilled }: { isFilled: boolean }) => {
  return (
    <svg viewBox="0 0 24 24" className="size-2.5 sm:size-3" aria-hidden="true">
      <path
        d="M12 2.5l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 16.8 6.4 19.7l1.1-6.2L3 9.1l6.2-.9L12 2.5z"
        className={isFilled ? 'fill-tooltip-star stroke-white/30' : 'fill-gray-500'}
        strokeWidth={isFilled ? 1 : 0}
      />
    </svg>
  );
};

const StarRow = ({ limit, filled }: { limit: number; filled: number }) => {
  return (
    <div className="flex justify-center">
      {Array.from({ length: limit }, (_, index) => {
        const order = index + 1;
        const hasGroupGap = order < limit && order % GROUP_SIZE === 0;

        return (
          <span key={order} className={cn(hasGroupGap && 'mr-2')}>
            <StarIcon isFilled={index < filled} />
          </span>
        );
      })}
    </div>
  );
};

/** 게임 툴팁처럼 별을 15개씩 두 줄로 나눠 표시합니다. */
export const StarForce = ({ starforce, limit }: { starforce: number; limit: number }) => {
  const safeLimit = Math.max(0, Math.min(limit, ROW_SIZE * 2));
  const safeStarforce = Math.max(0, Math.min(starforce, safeLimit));

  if (safeLimit === 0) return null;

  return (
    <div className="flex flex-col items-center gap-px" aria-label={`스타포스 ${safeStarforce}/${safeLimit}`}>
      <StarRow limit={Math.min(safeLimit, ROW_SIZE)} filled={Math.min(safeStarforce, ROW_SIZE)} />
      {safeLimit > ROW_SIZE && <StarRow limit={safeLimit - ROW_SIZE} filled={Math.max(0, safeStarforce - ROW_SIZE)} />}
    </div>
  );
};
