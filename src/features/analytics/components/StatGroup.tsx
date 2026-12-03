/**
 * @fileoverview A titled group of figures, one per row.
 *
 * The trip page used to show ten cards of the same size and weight, so the
 * reader had to read every title to find the one figure they came for. A
 * group names the subject once (money, guests and rooms, travel), and each
 * row puts the label and what it is made of on the left and the number on
 * the right, where the eye can run down the column.
 *
 * @module features/analytics/components/StatGroup
 */

import { type ReactElement, type ReactNode, memo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

// ============================================================================
// Type Definitions
// ============================================================================

export interface StatGroupProps {
  /** What every figure in the group is about. */
  readonly title: string;
  /** The rows. */
  readonly children: ReactNode;
  /** Extra classes for the card. */
  readonly className?: string;
}

export interface StatRowProps {
  /** What the number counts. */
  readonly label: string;
  /** The number itself. */
  readonly value: number | string;
  /** What the number is made of, under the label. */
  readonly hint?: string;
  /** Test hook on the number, as on `StatCard`. */
  readonly testId?: string;
  /** Where the figure can be acted on. The whole row becomes the link. */
  readonly href?: string;
  /** Draws the number in the warning tone: something here needs doing. */
  readonly attention?: boolean;
}

// ============================================================================
// Components
// ============================================================================

const StatGroup = memo(function StatGroup({
  title,
  children,
  className,
}: StatGroupProps): ReactElement {
  return (
    <Card className={cn('gap-2', className)}>
      <CardHeader>
        <CardTitle className="font-display text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="divide-y">{children}</div>
      </CardContent>
    </Card>
  );
});

const StatRow = memo(function StatRow({
  label,
  value,
  hint,
  testId,
  href,
  attention = false,
}: StatRowProps): ReactElement {
  const body = (
    <>
      <div className="min-w-0">
        <p className="text-sm">{label}</p>
        {hint !== undefined && hint !== '' && (
          <p className="text-xs text-muted-foreground">{hint}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <span
          className={cn(
            'text-xl font-semibold tabular-nums',
            attention && 'text-warning-on-surface',
          )}
          data-testid={testId}
          data-slot="stat-value"
        >
          {value}
        </span>
        {href !== undefined && (
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
    </>
  );

  const rowClass = 'flex items-center justify-between gap-4 py-3';

  if (href === undefined) {
    return (
      <div className={rowClass} data-slot="stat-row">
        {body}
      </div>
    );
  }

  return (
    <Link
      to={href}
      data-slot="stat-row"
      className={cn(
        rowClass,
        '-mx-2 rounded-md px-2 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      {body}
    </Link>
  );
});

export { StatGroup, StatRow };
