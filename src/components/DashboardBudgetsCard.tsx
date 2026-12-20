import { PiggyBank } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BudgetProgressBar } from '@/components/BudgetProgressBar';
import { useBudgets } from '@/hooks/useBudgets';

export function budgetMonthLabel(month: string) {
  return format(parseISO(month + '-01'), "MMMM 'de' yyyy", { locale: ptBR });
}

export function DashboardBudgetsCard({ month, onView, onCreate }: { month: string; onView: () => void; onCreate: () => void }) {
  const { data, isError } = useBudgets(month);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0 p-4 sm:p-5">
        <div>
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg"><PiggyBank className="size-5 text-primary" />Orçamentos do mês</CardTitle>
          <CardDescription className="mt-1 capitalize">{budgetMonthLabel(month)}</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={onView}>Ver todos</Button>
      </CardHeader>
      <CardContent className="px-4 pb-4 sm:px-5 sm:pb-5">
        {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível atualizar os orçamentos.</p> : !data ? (
          <p role="status" className="text-sm text-muted-foreground">Carregando orçamentos…</p>
        ) : data.statuses.length ? (
          <div className="grid gap-3 md:grid-cols-3">{data.statuses.slice(0, 3).map((status) => <BudgetProgressBar key={status.budget.id} status={status} />)}</div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2">
            <p className="text-sm text-muted-foreground">Nenhum orçamento por categoria.</p>
            <Button size="sm" variant="outline" onClick={onCreate}>Criar orçamento</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
