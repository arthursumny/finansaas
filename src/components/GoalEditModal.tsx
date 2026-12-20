import { useId, useState, type FormEvent } from 'react';
import { addDays, format } from 'date-fns';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MoneyInput } from '@/components/MoneyInput';
import type { Goal, GoalFormData } from '@/hooks/useGoals';

export function GoalEditModal({ goal, onClose, onSave }: {
  goal: Goal | null;
  onClose: () => void;
  onSave: (data: GoalFormData) => Promise<void>;
}) {
  const field = useId();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [description, setDescription] = useState(goal?.description ?? '');
  const [amount, setAmount] = useState(goal?.target_amount ?? 0);
  const [date, setDate] = useState(goal?.target_date ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!title.trim() || !amount) { setError('Informe o título e um valor maior que zero.'); return; }
    if (date && date < tomorrow) { setError('Informe uma data futura para o prazo.'); return; }
    setError('');
    setSaving(true);
    try {
      await onSave({
        title: title.trim(), description: description.trim() || null, target_amount: amount, target_date: date || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a meta.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:p-6">
        <DialogHeader className="pr-6">
          <DialogTitle>{goal ? 'Editar meta' : 'Nova meta'}</DialogTitle>
          <DialogDescription>Defina quanto deseja guardar nesta caixinha.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={field + '-title'}>Título</Label>
            <Input id={field + '-title'} value={title} onChange={(event) => setTitle(event.target.value)} required disabled={saving} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={field + '-description'}>Descrição (opcional)</Label>
            <Textarea id={field + '-description'} value={description} onChange={(event) => setDescription(event.target.value)} disabled={saving} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={field + '-amount'}>Valor da meta</Label>
            <MoneyInput id={field + '-amount'} value={amount} onChange={setAmount} disabled={saving} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={field + '-date'}>Prazo (opcional)</Label>
            <Input type="date" id={field + '-date'} value={date} min={tomorrow} onChange={(event) => setDate(event.target.value)} disabled={saving} />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:space-x-0">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
            <Button disabled={saving}>{saving ? 'Salvando…' : 'Salvar meta'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
