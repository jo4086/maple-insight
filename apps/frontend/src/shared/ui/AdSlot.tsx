import { cn } from '@/shared/lib/cn';

const AD_SLOT_SIZES = {
  /** 300×250 중형 직사각형 */
  rectangle: 'h-[250px] w-[300px]',
} as const;

type AdSlotProps = {
  size?: keyof typeof AD_SLOT_SIZES;
  className?: string;
};

/**
 * 광고 자리만 미리 잡아 두는 빈 영역입니다. 아직 광고는 넣지 않습니다.
 * 크기를 고정해 두어 나중에 광고가 늦게 떠도 주변 레이아웃이 밀리지 않습니다.
 * 개발 서버에서만 자리 표시선을 보여 줍니다.
 */
export const AdSlot = ({ size = 'rectangle', className }: AdSlotProps) => {
  return (
    <div
      aria-hidden="true"
      data-ad-slot={size}
      className={cn(
        'mx-auto max-w-full shrink-0 rounded-lg',
        AD_SLOT_SIZES[size],
        import.meta.env.DEV && 'flex items-center justify-center border border-dashed border-app-border text-caption text-app-subtle',
        className,
      )}
    >
      {import.meta.env.DEV && '광고 영역'}
    </div>
  );
};
