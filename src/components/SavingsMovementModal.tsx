import { useId, useState, type FormEvent } from 'react';
import { format } from 'date-fns';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MoneyInput } from '@/components/MoneyInput';
import type { ReserveMovementInput } from '@/hooks/useReserve';
import { formatCurrency } from '@/lib/utils';

export type SavingsBox = { id: string; title: string; balance: number };

export function SavingsMovementModal({ type, boxes, showSelector = false, onClose, onSave }: {
  type: ReserveMovementInput['type'];
  boxes: SavingsBox[];
  showSelector?: boolean;
  onClose: () => void;
  onSave: (id: string, movement: ReserveMovementInput) => Promise<unknown>;
}) {
  const field = useId();
  const [boxId, setBoxId] = useState(boxes[0]?.id ?? '');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const box = boxes.find(({ id }) => id === boxId);
  const action = type === 'deposit' ? 'Guardar' : 'Resgatar';
  const exceedsBalance = type === 'withdrawal' && !!box && amount > box.balance;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!box || !date || !amount || exceedsBalance || saving) return;
    setSaving(true);
    setError('');
    try {
      await onSave(box.id, { type, amount, date, note: note.trim() || undefined });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível registrar o movimento.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle>{action} dinheiro</DialogTitle>
          <DialogDescription>{box ? `${box.title} · Saldo de ${formatCurrency(box.balance)}` : 'Selecione uma caixinha.'}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          {showSelector && (
            <div className="grid gap-2">
              <Label htmlFor={field + '-box'}>Caixinha</Label>
              <Select value={boxId} disabled={saving} onValueChange={(id) => { setBoxId(id); setError(''); }}>
                <SelectTrigger id={field + '-box'} className="min-w-0 [&>span]:truncate"><SelectValue /></SelectTrigger>
                <SelectContent>{boxes.map(({ id, title }) => <SelectItem key={id} value={id}>{title}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor={field + '-amount'}>Valor</Label>
            <MoneyInput id={field + '-amount'} value={amount} onChange={(value) => { setAmount(value); setError(''); }} disabled={saving} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={field + '-date'}>Data</Label>
            <Input id={field + '-date'} type="date" value={date} onChange={(event) => setDate(event.target.value)} disabled={saving} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={field + '-note'}>Observação (opcional)</Label>
            <Input id={field + '-note'} value={note} onChange={(event) => setNote(event.target.value)} disabled={saving} />
          </div>
          {(exceedsBalance || error) && (
            <p role="alert" className="text-sm text-destructive">
              {exceedsBalance ? 'O valor do resgate excede o saldo da caixinha.' : error}
            </p>
          )}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
            <Button disabled={saving || !box || !amount || exceedsBalance}>{saving ? 'Salvando…' : action}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
