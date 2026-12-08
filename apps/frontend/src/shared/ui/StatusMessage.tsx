import type { ReactNode } from 'react';

import { Spinner } from './Spinner';

import { cn } from '@/shared/lib/cn';

type StatusMessageProps = {
  tone?: 'loading' | 'error' | 'empty';
  title: string;
  description?: ReactNode;
  className?: string;
};

export const StatusMessage = ({ tone = 'empty', title, description, className }: StatusMessageProps) => {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-16 text-center', className)} role={tone === 'error' ? 'alert' : 'status'}>
      {tone === 'loading' && <Spinner className="size-7" />}
      <p className={cn('text-base font-bold', tone === 'error' ? 'text-app-danger' : 'text-app-text')}>{title}</p>
      {description && <div className="muted-text max-w-md">{description}</div>}
    </div>
  );
};
