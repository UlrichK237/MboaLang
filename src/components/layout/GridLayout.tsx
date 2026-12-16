import React from 'react';
import {cn} from '@/src/lib/utils';

interface GridLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

export function GridLayout({
  children,
  className,
  ...props
}: GridLayoutProps) {
  return (
    <div
      data-testid="grid-layout"
      className={cn(
        'grid w-full grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
