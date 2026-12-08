import { cn } from '@/shared/lib/cn';

export const Spinner = ({ className }: { className?: string }) => {
  return <span className={cn('inline-block size-5 animate-spin rounded-full border-2 border-app-border-strong border-t-app-accent', className)} aria-hidden="true" />;
};
