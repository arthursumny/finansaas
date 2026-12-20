import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export type ReserveMovementInput = {
  type: 'deposit' | 'withdrawal';
  amount: number;
  date: string;
  note?: string;
};

export type ReserveMovement = Omit<ReserveMovementInput, 'note'> & {
  id: string;
  note: string | null;
};

type Reserve = {
  balance: number;
  movements: ReserveMovement[];
};

export function useReserve() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ['reserve', user?.id];
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const query = useQuery({
    queryKey,
    queryFn: () => apiFetch<Reserve>('/reserve'),
    enabled: !!user,
  });
  const create = useMutation({
    mutationFn: (movement: ReserveMovementInput) => apiFetch('/reserve/movements', {
      method: 'POST',
      body: JSON.stringify(movement),
    }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiFetch(`/reserve/movements/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
  return { ...query, create, remove };
}
