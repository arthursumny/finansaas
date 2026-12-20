import { useState } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { BudgetEditModal } from '@/components/BudgetEditModal';
import { BudgetProgressBar } from '@/components/BudgetProgressBar';
import { budgetMonthLabel } from '@/components/DashboardBudgetsCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { useBudgets, type Budget } from '@/hooks/useBudgets';
import { useCategories } from '@/hooks/useCategories';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency } from '@/lib/utils';

export function BudgetManager({ month, onBack, createOnOpen = false }: { month: string; onBack: () => void; createOnOpen?: boolean }) {
  const { data, isError, save, remove } = useBudgets(month);
  const { categories, loading: categoriesLoading } = useCategories();
  const { toast } = useToast();
  const [edit, setEdit] = useState<{ budget: Budget | null } | null>(createOnOpen ? { budget: null } : null);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const statuses = data?.statuses ?? [];
  const totals = statuses.reduce((sum, { budget, spent, percentage }) => ({
    limit: sum.limit + Math.round(budget.amount * 100),
    spent: sum.spent + Math.round(spent * 100),
    warning: sum.warning + Number(percentage >= 80 && percentage < 100),
    exceeded: sum.exceeded + Number(percentage >= 100),
  }), { limit: 0, spent: 0, warning: 0, exceeded: 0 });

  const deleteBudget = async () => {
    if (!deleteTarget || remove.isPending) return;
    setDeleteError('');
    try {
      await remove.mutateAsync(deleteTarget.id);
      setDeleteTarget(null);
      toast({ title: 'Orçamento excluído' });
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Não foi possível excluir o orçamento.');
    }
  };

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <Button variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 size-4" />Voltar</Button>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Orçamentos de {budgetMonthLabel(month)}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Compras no cartão contam no mês da fatura. Orçamentos anuais somam as despesas do ano de referência.</p>
        </div>
        <Button disabled={!data || categoriesLoading} onClick={() => setEdit({ budget: null })}><Plus className="mr-2 size-4" />Novo orçamento</Button>
      </div>
      {isError ? <p role="alert" className="text-sm text-destructive">Não foi possível atualizar os orçamentos.</p> : !data ? (
        <p role="status" className="text-sm text-muted-foreground">Carregando orçamentos…</p>
      ) : statuses.length ? (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Total orçado</dt><dd className="font-semibold tabular-nums">{formatCurrency(totals.limit / 100)}</dd></Card>
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Total gasto</dt><dd className="font-semibold tabular-nums">{formatCurrency(totals.spent / 100)}</dd></Card>
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Saldo dos limites</dt><dd className="font-semibold tabular-nums">{formatCurrency((totals.limit - totals.spent) / 100)}</dd></Card>
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Atenção / no limite ou acima</dt><dd className="font-semibold tabular-nums">{totals.warning} / {totals.exceeded}</dd></Card>
          </dl>
          <div className="grid gap-3 sm:grid-cols-2">
            {statuses.map((status) => (
              <BudgetProgressBar key={status.budget.id} status={status} actions={<>
                <Button size="icon" variant="ghost" disabled={categoriesLoading} aria-label={`Editar orçamento de ${status.budget.category_name}`}
                  onClick={() => setEdit({ budget: status.budget })}><Pencil className="size-4" /></Button>
                <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Excluir orçamento de ${status.budget.category_name}`}
                  onClick={() => { setDeleteError(''); setDeleteTarget(status.budget); }}><Trash2 className="size-4" /></Button>
              </>} />
            ))}
          </div>
        </>
      ) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">Crie um orçamento para acompanhar os gastos de uma categoria.</p>}

      {edit && data && !categoriesLoading && (
        <BudgetEditModal isOpen onClose={() => setEdit(null)} budget={edit.budget} isEditing={!!edit.budget}
          categories={categories.filter(({ type }) => type === 'expense' || !!edit.budget)}
          existingBudgets={statuses.map(({ budget }) => budget)}
          onSubmit={async (form) => {
            await save.mutateAsync({ id: edit.budget?.id, data: form });
            toast({ title: edit.budget ? 'Orçamento atualizado' : 'Orçamento criado' });
          }} />
      )}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !remove.isPending) setDeleteTarget(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir orçamento?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">O limite de “{deleteTarget?.category_name}” será removido.</AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={remove.isPending} className="mt-0">Cancelar</AlertDialogCancel>
            <Button variant="destructive" onClick={deleteBudget} disabled={remove.isPending}>{remove.isPending ? 'Excluindo…' : 'Excluir orçamento'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
