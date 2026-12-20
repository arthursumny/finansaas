import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export interface BudgetFormData {
  category_id: string;
  amount: number;
  period: 'monthly' | 'yearly';
}

export interface Budget extends BudgetFormData {
  id: string;
  category_name: string;
}

export interface BudgetStatus {
  budget: Budget;
  spent: number;
  remaining: number;
  percentage: number;
  isOverBudget: boolean;
}

export const BUDGETS_QUERY_KEY = ['budget-status'];

export function useBudgets(month: string) {
  const { user } = useAuth();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: [...BUDGETS_QUERY_KEY, user?.id] });
  const query = useQuery({
    queryKey: [...BUDGETS_QUERY_KEY, user?.id, month],
    queryFn: () => apiFetch<{ month: string; statuses: BudgetStatus[] }>(`/budgets/status?month=${month}`),
    enabled: !!user,
  });
  const save = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: BudgetFormData }) => {
      const { error } = await (id
        ? supabase.from('budgets').update(data).eq('id', id)
        : supabase.from('budgets').insert(data));
      if (error) throw error;
    },
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('budgets').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: refresh,
  });

  return { ...query, save, remove };
}
