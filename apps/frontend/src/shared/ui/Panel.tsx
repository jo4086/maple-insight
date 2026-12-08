import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

type PanelProps = {
  title?: ReactNode;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
};

export const Panel = ({ title, actions, className, bodyClassName, children }: PanelProps) => {
  return (
    <section className={cn('panel', className)}>
      {(title || actions) && (
        <header className="panel-header">
          {title && <h2 className="section-title">{title}</h2>}
          {actions}
        </header>
      )}
      <div className={cn('panel-body', bodyClassName)}>{children}</div>
    </section>
  );
};
