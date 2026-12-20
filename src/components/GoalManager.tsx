import { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { useGoals, type Goal } from '@/hooks/useGoals';
import { GoalEditModal } from '@/components/GoalEditModal';
import { GoalProgressCard } from '@/components/GoalProgressCard';
import { SavingsMovementModal } from '@/components/SavingsMovementModal';
import { SavingsHistoryModal } from '@/components/SavingsHistoryModal';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { formatCurrency } from '@/lib/utils';

type GoalAction = { kind: 'edit' | 'delete' | 'deposit' | 'withdrawal' | 'history'; id: string } | { kind: 'new' };

export function GoalManager({ onBack, createOnOpen = false }: { onBack: () => void; createOnOpen?: boolean }) {
  const { data, isError, save, remove, move, removeMovement } = useGoals();
  const [action, setAction] = useState<GoalAction | null>(createOnOpen ? { kind: 'new' } : null);
  const [deleteError, setDeleteError] = useState('');
  const goals = data?.goals ?? [];
  const active = goals.filter((goal) => goal.status === 'active');
  const completed = goals.filter((goal) => goal.status === 'completed');
  const inactive = goals.filter((goal) => goal.status === 'paused' || goal.status === 'cancelled');
  const selected = action && 'id' in action ? goals.find(({ id }) => id === action.id) : undefined;
  const total = goals.reduce((sum, goal) => sum + Math.round(goal.current_amount * 100), 0) / 100;
  const close = () => setAction(null);

  const deleteGoal = async () => {
    if (!selected || remove.isPending) return;
    setDeleteError('');
    try {
      await remove.mutateAsync(selected.id);
      close();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Não foi possível excluir a meta.');
    }
  };

  const list = (items: Goal[], empty: string) => items.length ? (
    <div className="grid gap-3 lg:grid-cols-2">
      {items.map((goal) => <GoalProgressCard
        key={goal.id}
        goal={goal}
        onEdit={() => setAction({ kind: 'edit', id: goal.id })}
        onDelete={() => { setDeleteError(''); setAction({ kind: 'delete', id: goal.id }); }}
        onDeposit={() => setAction({ kind: 'deposit', id: goal.id })}
        onWithdraw={() => setAction({ kind: 'withdrawal', id: goal.id })}
        onHistory={() => setAction({ kind: 'history', id: goal.id })}
      />)}
    </div>
  ) : <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">{empty}</p>;

  return (
    <section className="mx-auto max-w-5xl space-y-5">
      <Button variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 size-4" />Voltar</Button>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold sm:text-2xl">Metas de economia</h1>
        <Button onClick={() => setAction({ kind: 'new' })}><Plus className="mr-2 size-4" />Nova meta</Button>
      </div>
      {data ? (
        <>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Card className="col-span-2 p-3 sm:col-span-1">
              <dt className="text-sm text-muted-foreground">Total guardado nas metas</dt>
              <dd className="font-semibold tabular-nums">{formatCurrency(total)}</dd>
            </Card>
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Metas ativas</dt><dd className="font-semibold tabular-nums">{active.length}</dd></Card>
            <Card className="p-3"><dt className="text-sm text-muted-foreground">Concluídas</dt><dd className="font-semibold tabular-nums">{completed.length}</dd></Card>
          </dl>
          <Tabs defaultValue="active">
            <TabsList><TabsTrigger value="active">Ativas</TabsTrigger><TabsTrigger value="completed">Concluídas</TabsTrigger></TabsList>
            <TabsContent value="active">{list(active, 'Nenhuma meta ativa. Crie uma meta para começar a guardar.')}</TabsContent>
            <TabsContent value="completed">{list(completed, 'Nenhuma meta concluída.')}</TabsContent>
          </Tabs>
          {inactive.length > 0 && (
            <details className="space-y-3">
              <summary className="w-fit cursor-pointer rounded text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Pausadas e canceladas
              </summary>
              {list(inactive, '')}
            </details>
          )}
        </>
      ) : <p role={isError ? 'alert' : 'status'} className={isError ? 'text-destructive' : 'text-muted-foreground'}>{isError ? 'Não foi possível carregar as metas.' : 'Carregando metas…'}</p>}

      {(action?.kind === 'new' || (action?.kind === 'edit' && selected)) && (
        <GoalEditModal goal={selected ?? null} onClose={close}
          onSave={(form) => save.mutateAsync({ id: selected?.id, data: form })} />
      )}
      {selected && (action?.kind === 'deposit' || action?.kind === 'withdrawal') && (
        <SavingsMovementModal type={action.kind} boxes={[{ id: selected.id, title: selected.title, balance: selected.current_amount }]}
          onClose={close} onSave={(id, movement) => move.mutateAsync({ id, movement })} />
      )}
      {selected && action?.kind === 'history' && (
        <SavingsHistoryModal title={selected.title} balance={selected.current_amount}
          movements={data?.movements.filter(({ goal_id }) => goal_id === selected.id) ?? []}
          onClose={close} onRemove={(movementId) => removeMovement.mutateAsync({ id: selected.id, movementId })} />
      )}
      <AlertDialog open={action?.kind === 'delete'} onOpenChange={(open) => { if (!open && !remove.isPending) close(); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir meta?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              A meta “{selected?.title}” e seu histórico serão excluídos.
              {selected && selected.current_amount > 0 && ` Os ${formatCurrency(selected.current_amount)} guardados voltarão ao Saldo Atual livre.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={remove.isPending} className="mt-0">Cancelar</AlertDialogCancel>
            <Button variant="destructive" onClick={deleteGoal} disabled={remove.isPending}>{remove.isPending ? 'Excluindo…' : 'Excluir meta'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
