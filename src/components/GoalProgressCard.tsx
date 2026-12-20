import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { goalProgress, type Goal } from '@/hooks/useGoals';
import { formatCurrency } from '@/lib/utils';

export function GoalProgress({ goal }: { goal: Goal }) {
  const { percentage } = goalProgress(goal);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap justify-between gap-x-2 text-sm tabular-nums">
        <span>{formatCurrency(goal.current_amount)} <span className="text-muted-foreground">/ {formatCurrency(goal.target_amount)}</span></span>
        <span className="font-medium">{Math.floor(percentage)}%</span>
      </div>
      <Progress value={percentage} aria-label={`Progresso de ${goal.title}`} className="h-2 bg-muted" />
    </div>
  );
}

export function GoalProgressCard({ goal, onEdit, onDelete, onDeposit, onWithdraw, onHistory }: {
  goal: Goal;
  onEdit: () => void;
  onDelete: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onHistory: () => void;
}) {
  const { remaining } = goalProgress(goal);
  const deadline = goal.target_date ? parseISO(goal.target_date) : null;
  const date = deadline && isValid(deadline) ? deadline : null;
  const days = date ? differenceInCalendarDays(date, new Date()) : 0;
  const due = days > 0 ? `${days} ${days === 1 ? 'dia restante' : 'dias restantes'}` : days === 0 ? 'vence hoje' : 'prazo encerrado';

  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0 p-4">
        <div className="min-w-0 space-y-1">
          <CardTitle className="break-words text-base">{goal.title}</CardTitle>
          {goal.description && <p className="break-words text-sm text-muted-foreground">{goal.description}</p>}
          {goal.status === 'paused' && <Badge variant="secondary">Pausada</Badge>}
          {goal.status === 'cancelled' && <Badge variant="secondary">Cancelada</Badge>}
        </div>
        <div className="flex shrink-0">
          <Button variant="ghost" size="icon" aria-label={`Editar ${goal.title}`} onClick={onEdit}><Pencil className="size-4" /></Button>
          <Button variant="ghost" size="icon" aria-label={`Excluir ${goal.title}`} className="text-destructive" onClick={onDelete}><Trash2 className="size-4" /></Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-4 pb-4">
        <GoalProgress goal={goal} />
        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="tabular-nums">{remaining ? `Faltam ${formatCurrency(remaining)}` : 'Meta atingida!'}</span>
          <span>{date ? `${format(date, 'dd/MM/yyyy')} · ${due}` : 'Sem prazo'}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <Button size="sm" className="px-1.5" onClick={onDeposit}>Guardar</Button>
          <Button size="sm" className="px-1.5" variant="outline" disabled={goal.current_amount <= 0} onClick={onWithdraw}>Resgatar</Button>
          <Button size="sm" className="px-1.5" variant="ghost" onClick={onHistory}>Histórico</Button>
        </div>
      </CardContent>
    </Card>
  );
}
