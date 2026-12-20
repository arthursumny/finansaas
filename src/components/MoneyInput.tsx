import { Input } from '@/components/ui/input';
import { formatCurrency } from '@/lib/utils';

export function MoneyInput({ id, value, onChange, disabled }: {
  id: string;
  value: number;
  onChange: (amount: number) => void;
  disabled?: boolean;
}) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      placeholder="R$ 0,00"
      value={value ? formatCurrency(value) : ''}
      onChange={(event) => {
        const cents = Number(event.target.value.replace(/\D/g, ''));
        if (Number.isSafeInteger(cents)) onChange(cents / 100);
      }}
      disabled={disabled}
      required
      className="tabular-nums"
    />
  );
}
