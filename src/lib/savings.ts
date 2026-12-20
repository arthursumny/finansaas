import type { ReserveMovement } from '@/hooks/useReserve';

type SavingsMovement = Pick<ReserveMovement, 'amount' | 'date' | 'type'> & { goal_id?: string };

export function savingsBalanceThroughMonth(movements: SavingsMovement[], month: string) {
  const balances = new Map<string | undefined, bigint>();
  for (const movement of movements) {
    if (movement.date.slice(0, 7) > month) continue;
    const amount = BigInt(Math.round(movement.amount * 100));
    const balance = balances.get(movement.goal_id) ?? 0n;
    balances.set(movement.goal_id, balance + (movement.type === 'deposit' ? amount : -amount));
  }
  let cents = 0n;
  for (const balance of balances.values()) {
    if (balance > 0n) cents += balance;
  }
  return Number(cents) / 100;
}

export function freeBalance(paidTransactions: number, reserve: number, goals: number) {
  return Math.round((paidTransactions - reserve - goals) * 100) / 100;
}
