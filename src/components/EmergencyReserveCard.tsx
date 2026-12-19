import { useState, type FormEvent } from 'react';
import { format, parseISO } from 'date-fns';
import { History, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { ReserveMovement, useReserve } from '@/hooks/useReserve';
import { formatCurrency } from '@/lib/utils';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from './ui/alert-dialog';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';

function maskAmount(value: string) {
  const [integer, decimal] = value.replace(/[^\d,]/g, '').split(',');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimal === undefined ? grouped : `${grouped || '0'},${decimal.slice(0, 2)}`;
}

export function EmergencyReserveCard({ reserve }: { reserve: ReturnType<typeof useReserve> }) {
  const { toast } = useToast();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [movementType, setMovementType] = useState<ReserveMovement['type'] | null>(null);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ReserveMovement | null>(null);
  const balance = reserve.data?.balance ?? 0;

  function openMovement(type: ReserveMovement['type']) {
    setAmount('');
    setDate(format(new Date(), 'yyyy-MM-dd'));
    setNote('');
    setError('');
    setMovementType(type);
  }

  async function saveMovement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!movementType || reserve.create.isPending) return;
    const value = Number(amount.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    if (movementType === 'withdrawal' && value > balance) {
      setError('O valor do resgate excede o saldo da reserva.');
      return;
    }
    setError('');
    try {
      await reserve.create.mutateAsync({ type: movementType, amount: value, date, note });
      toast({ title: movementType === 'deposit' ? 'Aporte registrado' : 'Resgate registrado' });
      setMovementType(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível registrar o movimento.');
    }
  }

  async function deleteMovement() {
    if (!deleteTarget || reserve.remove.isPending) return;
    try {
      await reserve.remove.mutateAsync(deleteTarget.id);
      toast({ title: 'Movimento excluído' });
      setDeleteTarget(null);
    } catch (cause) {
      toast({
        title: 'Não foi possível excluir o movimento',
        description: cause instanceof Error ? cause.message : undefined,
        variant: 'destructive',
      });
    }
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-secondary">Reserva de emergência</CardTitle>
        <ShieldCheck className="h-5 w-5 text-primary" aria-hidden="true" />
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xl font-semibold text-primary" aria-live="polite">
          {reserve.data ? formatCurrency(balance) : reserve.isError ? 'Saldo indisponível' : 'Carregando…'}
        </div>
        <div className="flex flex-wrap gap-2">
          {reserve.isError && <Button size="sm" variant="outline" onClick={() => void reserve.refetch()}>Tentar novamente</Button>}
          <Button size="sm" disabled={!reserve.data} onClick={() => openMovement('deposit')}>Guardar</Button>
          <Button size="sm" variant="outline" disabled={!reserve.data} onClick={() => openMovement('withdrawal')}>Resgatar</Button>
          <Button size="sm" variant="ghost" disabled={!reserve.data} onClick={() => setHistoryOpen(true)}>
            <History className="mr-2 h-4 w-4" /> Histórico
          </Button>
        </div>
      </CardContent>

      <Dialog open={movementType !== null} onOpenChange={(open) => !open && !reserve.create.isPending && setMovementType(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{movementType === 'deposit' ? 'Guardar na reserva' : 'Resgatar da reserva'}</DialogTitle>
            <DialogDescription>Saldo da reserva {formatCurrency(balance)}</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveMovement} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reserve-amount">Valor (R$)</Label>
              <Input id="reserve-amount" inputMode="decimal" placeholder="0,00" value={amount} required
                onChange={(event) => { setAmount(maskAmount(event.target.value)); setError(''); }} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reserve-date">Data</Label>
              <Input id="reserve-date" type="date" value={date} required onChange={(event) => setDate(event.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reserve-note">Observação (opcional)</Label>
              <Input id="reserve-note" value={note} onChange={(event) => setNote(event.target.value)} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={reserve.create.isPending}>
              {reserve.create.isPending ? 'Salvando…' : movementType === 'deposit' ? 'Guardar' : 'Resgatar'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Histórico da reserva</DialogTitle>
            <DialogDescription>Saldo da reserva {formatCurrency(balance)}</DialogDescription>
          </DialogHeader>
          {reserve.data?.movements.length ? (
            <ul className="divide-y">
              {reserve.data.movements.map((movement) => (
                <li key={movement.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium">{movement.type === 'deposit' ? 'Aporte' : 'Resgate'}</div>
                    <time dateTime={movement.date} className="text-muted-foreground">{format(parseISO(movement.date), 'dd/MM/yyyy')}</time>
                    {movement.note && <p className="break-words text-muted-foreground">{movement.note}</p>}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <span className="font-medium">{movement.type === 'deposit' ? '+' : '−'}{formatCurrency(movement.amount)}</span>
                    <Button size="icon" variant="ghost" aria-label={`Excluir movimento de ${format(parseISO(movement.date), 'dd/MM/yyyy')}`}
                      onClick={() => setDeleteTarget(movement)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nenhum movimento registrado.</p>}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && !reserve.remove.isPending && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir movimento da reserva</AlertDialogTitle>
            <AlertDialogDescription>
              Confirma a exclusão deste movimento de {formatCurrency(deleteTarget?.amount ?? 0)}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reserve.remove.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={reserve.remove.isPending} onClick={(event) => { event.preventDefault(); void deleteMovement(); }}>
              {reserve.remove.isPending ? 'Excluindo…' : 'Excluir movimento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
