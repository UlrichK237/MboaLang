import React from 'react';
import {cn} from '@/src/lib/utils';

export type FormLayoutMaxWidth = 'xl' | '2xl';

interface FormLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  aside?: React.ReactNode;
  mainMaxWidth?: FormLayoutMaxWidth;
  mainClassName?: string;
  asideClassName?: string;
}

const MAIN_MAX_WIDTH_CLASSES: Record<FormLayoutMaxWidth, string> = {
  xl: 'max-w-xl',
  '2xl': 'max-w-2xl',
};

export function FormLayout({
  children,
  aside,
  mainMaxWidth = 'xl',
  className,
  mainClassName,
  asideClassName,
  ...props
}: FormLayoutProps) {
  return (
    <div
      data-testid="form-layout"
      className={cn(
        'flex w-full flex-col gap-8 lg:flex-row lg:items-start',
        className,
      )}
      {...props}
    >
      <div
        data-testid="form-layout-main"
        className={cn(
          'w-full min-w-0',
          MAIN_MAX_WIDTH_CLASSES[mainMaxWidth],
          mainClassName,
        )}
      >
        {children}
      </div>
      {aside ? (
        <aside
          data-testid="form-layout-aside"
          className={cn('hidden min-w-0 lg:block lg:flex-1', asideClassName)}
        >
          {aside}
        </aside>
      ) : null}
    </div>
  );
}
