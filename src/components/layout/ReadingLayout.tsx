import React from 'react';
import {cn} from '@/src/lib/utils';

interface ReadingLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  toc?: React.ReactNode;
  aside?: React.ReactNode;
  hideAsideBelowXl?: boolean;
  mainClassName?: string;
  asideClassName?: string;
}

export function ReadingLayout({
  children,
  toc,
  aside,
  hideAsideBelowXl = true,
  className,
  mainClassName,
  asideClassName,
  ...props
}: ReadingLayoutProps) {
  const sidebar = toc ?? aside;

  return (
    <div
      data-testid="reading-layout"
      className={cn(
        'flex w-full flex-col gap-8 xl:flex-row xl:items-start xl:gap-12',
        className,
      )}
      {...props}
    >
      <div
        data-testid="reading-layout-main"
        className={cn('w-full min-w-0 max-w-3xl', mainClassName)}
      >
        {children}
      </div>
      {sidebar ? (
        <aside
          data-testid="reading-layout-aside"
          className={cn(
            hideAsideBelowXl
              ? 'hidden xl:sticky xl:top-20 xl:block xl:w-72 xl:shrink-0'
              : 'w-full xl:sticky xl:top-20 xl:w-80 xl:shrink-0',
            asideClassName,
          )}
        >
          {sidebar}
        </aside>
      ) : null}
    </div>
  );
}
