import * as React from 'react';
import {cn} from '@/src/lib/utils';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({className, ...props}, ref) => (
  // eslint-disable-next-line jsx-a11y/label-has-associated-control -- Composant générique : htmlFor ou contrôle imbriqué fourni par l'appelant.
  <label
    ref={ref}
    className={cn(
      'text-sm font-medium leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
      className,
    )}
    {...props}
  />
));
Label.displayName = 'Label';
