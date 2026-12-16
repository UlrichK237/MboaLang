import React from 'react';
import {cn} from '@/src/lib/utils';

export type SplitLayoutListWidth = '24rem' | '26rem' | '28rem';

interface SplitLayoutProps extends React.HTMLAttributes<HTMLDivElement> {
  list: React.ReactNode;
  detail: React.ReactNode;
  listWidth?: SplitLayoutListWidth;
  listClassName?: string;
  detailClassName?: string;
}

const LIST_WIDTH_CLASSES: Record<SplitLayoutListWidth, string> = {
  '24rem': 'xl:w-[24rem]',
  '26rem': 'xl:w-[26rem]',
  '28rem': 'xl:w-[28rem]',
};

export function SplitLayout({
  list,
  detail,
  listWidth = '26rem',
  className,
  listClassName,
  detailClassName,
  ...props
}: SplitLayoutProps) {
  return (
    <div
      data-testid="split-layout"
      className={cn(
        'flex w-full flex-col gap-6 xl:flex-row xl:items-start xl:gap-8',
        className,
      )}
      {...props}
    >
      <div
        data-testid="split-layout-list"
        className={cn(
          'w-full min-w-0 xl:shrink-0',
          LIST_WIDTH_CLASSES[listWidth],
          listClassName,
        )}
      >
        {list}
      </div>
      <div
        data-testid="split-layout-detail"
        className={cn('w-full min-w-0 flex-1', detailClassName)}
      >
        {detail}
      </div>
    </div>
  );
}
