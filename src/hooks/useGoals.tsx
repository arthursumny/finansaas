import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';
import type { ReserveMovement, ReserveMovementInput } from './useReserve';

export interface Goal {
  id: string;
  title: string;
  description: string | null;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  period: 'monthly' | 'yearly' | 'custom';
  status: 'active' | 'completed' | 'paused' | 'cancelled';
  completed_at: string | null;
}

export type GoalFormData = Pick<Goal, 'title' | 'description' | 'target_amount' | 'target_date'>;
type Goals = { goals: Goal[]; movements: (ReserveMovement & { goal_id: string })[] };

export function goalProgress(goal: Goal) {
  const percentage = goal.target_amount > 0 ? goal.current_amount / goal.target_amount * 100 : 0;
  return {
    percentage: Math.min(100, percentage),
    remaining: Math.max(0, Math.round((goal.target_amount - goal.current_amount) * 100) / 100),
  };
}

export function useGoals() {
  const { user } = useAuth();
  const client = useQueryClient();
  const queryKey = ['goals', user?.id];
  const refresh = () => client.invalidateQueries({ queryKey });
  const query = useQuery({
    queryKey,
    queryFn: () => apiFetch<Goals>('/goals'),
    enabled: !!user,
  });
  const save = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: GoalFormData }) => {
      const values = { ...data, period: 'custom' as const };
      const result = await (id
        ? supabase.from('goals').update(values).eq('id', id)
        : supabase.from('goals').insert(values)).select().single();
      if (result.error) throw result.error;
      if (!result.data) throw new Error('Meta não encontrada.');
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('goals').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const move = useMutation({
    mutationFn: ({ id, movement }: { id: string; movement: ReserveMovementInput }) =>
      apiFetch(`/goals/${encodeURIComponent(id)}/movements`, { method: 'POST', body: JSON.stringify(movement) }),
    onSuccess: refresh,
  });
  const removeMovement = useMutation({
    mutationFn: ({ id, movementId }: { id: string; movementId: string }) =>
      apiFetch(`/goals/${encodeURIComponent(id)}/movements/${encodeURIComponent(movementId)}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  return { ...query, save, remove, move, removeMovement };
}
