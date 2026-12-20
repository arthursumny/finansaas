import type { ReserveMovement } from '@/hooks/useReserve';

export function savingsBalanceThroughMonth(movements: ReserveMovement[], month: string) {
  const cents = movements.reduce((sum, movement) => {
    if (movement.date.slice(0, 7) > month) return sum;
    const amount = BigInt(Math.round(movement.amount * 100));
    return sum + (movement.type === 'deposit' ? amount : -amount);
  }, 0n);
  return Number(cents) / 100;
}

export function freeBalance(paidTransactions: number, reserve: number, goals: number) {
  return Math.round((paidTransactions - reserve - goals) * 100) / 100;
}
