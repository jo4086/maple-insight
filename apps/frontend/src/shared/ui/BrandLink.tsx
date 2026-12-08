import { Link } from 'react-router-dom';

import { cn } from '@/shared/lib/cn';

export const BrandLink = ({ compact = false, className }: { compact?: boolean; className?: string }) => {
  return (
    <Link to="/" className={cn('flex shrink-0 items-center gap-2 font-bold', className)} aria-label="Maple Insight 홈">
      <span className="flex size-9 items-center justify-center rounded-lg bg-app-accent text-caption font-black text-app-accent-contrast">MI</span>
      {!compact && <span className="hidden text-body sm:inline">Maple Insight</span>}
    </Link>
  );
};
