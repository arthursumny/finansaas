import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Shield, Target, Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { GoalProgress } from '@/components/GoalProgressCard';
import { SavingsMovementModal } from '@/components/SavingsMovementModal';
import { SavingsHistoryModal } from '@/components/SavingsHistoryModal';
import { useAuth } from '@/hooks/useAuth';
import type { useGoals } from '@/hooks/useGoals';
import type { useReserve } from '@/hooks/useReserve';
import { formatCurrency } from '@/lib/utils';

const reserveId = 'reserve';

export function SavingsCard({ reserve, goals, onViewGoals, onNewGoal }: {
  reserve: ReturnType<typeof useReserve>;
  goals: ReturnType<typeof useGoals>;
  onViewGoals: () => void;
  onNewGoal: () => void;
}) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [action, setAction] = useState<'deposit' | 'withdrawal' | 'history' | null>(null);
  const active = goals.data?.goals.filter((goal) => goal.status === 'active').slice(0, 3) ?? [];
  const reserveBalance = reserve.data?.balance ?? 0;
  const boxes = [
    { id: reserveId, title: 'Reserva de emergência', balance: reserveBalance },
    ...(goals.data?.goals ?? []).map((goal) => ({ id: `goal:${goal.id}`, title: goal.title, balance: goal.current_amount })),
  ];
  const total = boxes.reduce((sum, box) => sum + Math.round(box.balance * 100), 0) / 100;
  const ready = !!(reserve.data && goals.data);
  const failed = reserve.isError || goals.isError;

  return (
    <Card>
      <CardHeader className="gap-3 space-y-0 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <CardTitle className="flex items-center gap-2 text-base sm:text-lg"><Wallet className="size-5 text-primary" />Dinheiro guardado</CardTitle>
          <CardDescription className="mt-2">Total guardado</CardDescription>
          <p className="text-xl font-semibold tabular-nums sm:text-2xl">{ready ? formatCurrency(total) : '—'}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button disabled={!ready} onClick={() => setAction('deposit')}>Guardar</Button>
          <Button variant="outline" disabled={!ready || total <= 0} onClick={() => setAction('withdrawal')}>Resgatar</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-4 pb-4 sm:px-5 sm:pb-5">
        {failed ? (
          <p role="alert" className="text-sm text-destructive">Não foi possível atualizar todos os saldos.</p>
        ) : !ready && <p role="status" className="text-sm text-muted-foreground">Carregando saldos…</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2">
          <div className="flex items-center gap-2">
            <Shield className="size-4 shrink-0 text-primary" />
            <span className="text-sm font-medium">Reserva de emergência</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold tabular-nums">{reserve.data ? formatCurrency(reserveBalance) : '—'}</span>
            <Button variant="ghost" size="sm" disabled={!reserve.data} onClick={() => setAction('history')}>Histórico</Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-primary" />Metas</h4>
          <Button variant="ghost" size="sm" onClick={onViewGoals}>Ver todas</Button>
        </div>
        {active.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-3">
            {active.map((goal) => (
              <div key={goal.id} className="min-w-0 space-y-2 rounded-lg border p-3">
                <h5 className="break-words text-sm font-medium">{goal.title}</h5>
                <GoalProgress goal={goal} />
              </div>
            ))}
          </div>
        ) : goals.data && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2">
            <p className="text-sm text-muted-foreground">Nenhuma meta ativa.</p>
            <Button size="sm" variant="outline" onClick={onNewGoal}>Nova meta</Button>
          </div>
        )}
      </CardContent>

      {ready && (action === 'deposit' || action === 'withdrawal') && (
        <SavingsMovementModal type={action} showSelector
          boxes={action === 'deposit' ? boxes : [...boxes].sort((a, b) => Number(b.balance > 0) - Number(a.balance > 0))}
          onClose={() => setAction(null)}
          onSave={async (id, movement) => {
            if (id === reserveId) {
              await reserve.create.mutateAsync(movement);
              await client.invalidateQueries({ queryKey: ['goals', user?.id] });
            } else {
              await goals.move.mutateAsync({ id: id.slice('goal:'.length), movement });
              await client.invalidateQueries({ queryKey: ['reserve', user?.id] });
            }
          }} />
      )}
      {action === 'history' && reserve.data && (
        <SavingsHistoryModal title="Reserva de emergência" balance={reserveBalance}
          movements={reserve.data.movements} onClose={() => setAction(null)} onRemove={reserve.remove.mutateAsync} />
      )}
    </Card>
  );
}
