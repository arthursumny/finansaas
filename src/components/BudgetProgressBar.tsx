import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import type { BudgetStatus } from '@/hooks/useBudgets';
import { formatCurrency } from '@/lib/utils';

export function BudgetProgressBar({ status, actions }: { status: BudgetStatus; actions?: ReactNode }) {
  const { budget, spent, remaining, percentage } = status;
  const color = percentage >= 100 ? '[&>div]:bg-destructive' : percentage >= 80 ? '[&>div]:bg-warning' : '';
  const textColor = percentage >= 100 ? 'text-destructive' : percentage >= 80 ? 'text-amber-800 dark:text-amber-300' : 'text-muted-foreground';

  return (
    <div className="min-w-0 space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <h3 className="break-words text-sm font-semibold">{budget.category_name}</h3>
          <Badge variant="secondary">{budget.period === 'monthly' ? 'Mensal' : 'Anual'}</Badge>
        </div>
        {actions && <div className="flex shrink-0">{actions}</div>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm tabular-nums">
        <span>{formatCurrency(spent)} <span className="text-muted-foreground">/ {formatCurrency(budget.amount)}</span></span>
        <span className={textColor}>{remaining < 0 ? 'Estourou' : 'Restam'} {formatCurrency(Math.abs(remaining))} · {Math.floor(percentage)}%</span>
      </div>
      <Progress aria-label={`Gasto em ${budget.category_name}`} aria-valuetext={`${Math.floor(percentage)}% do orçamento`}
        value={Math.min(100, percentage)} className={`h-2 bg-muted ${color}`} />
    </div>
  );
}
