import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { ReserveMovement } from '@/hooks/useReserve';
import { formatCurrency } from '@/lib/utils';

export function SavingsHistoryModal({ title, balance, movements, onClose, onRemove }: {
  title: string;
  balance: number;
  movements: ReserveMovement[];
  onClose: () => void;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const [target, setTarget] = useState<ReserveMovement | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const remove = async () => {
    if (!target || pending) return;
    setPending(true);
    setError('');
    try {
      await onRemove(target.id);
      setTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível excluir o movimento.');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="pr-6">
            <DialogTitle className="break-words">Histórico · {title}</DialogTitle>
            <DialogDescription>Saldo de {formatCurrency(balance)}</DialogDescription>
          </DialogHeader>
          {movements.length > 0 ? (
            <ul className="divide-y divide-border">
              {movements.map((movement) => (
                <li key={movement.id} className="flex items-start justify-between gap-2 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">{movement.type === 'deposit' ? 'Aporte' : 'Resgate'}</p>
                    <time dateTime={movement.date} className="text-muted-foreground">{format(parseISO(movement.date), 'dd/MM/yyyy')}</time>
                    {movement.note && <p className="break-words text-muted-foreground">{movement.note}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="font-medium tabular-nums">{movement.type === 'deposit' ? '+' : '−'}{formatCurrency(movement.amount)}</span>
                    <Button size="icon" variant="ghost" aria-label="Excluir movimento" className="text-destructive"
                      onClick={() => { setError(''); setTarget(movement); }}><Trash2 className="size-4" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">Nenhum movimento registrado.</p>}
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!target} onOpenChange={(open) => { if (!open && !pending) setTarget(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir movimento?</AlertDialogTitle>
            <AlertDialogDescription>O movimento de {formatCurrency(target?.amount ?? 0)} será removido do histórico e o saldo será recalculado.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter className="gap-2 sm:space-x-0">
            <AlertDialogCancel disabled={pending} className="mt-0">Cancelar</AlertDialogCancel>
            <Button variant="destructive" onClick={remove} disabled={pending}>{pending ? 'Excluindo…' : 'Excluir'}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
