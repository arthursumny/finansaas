import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/MoneyInput';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Budget, BudgetFormData } from '@/hooks/useBudgets';
import { Category } from '@/hooks/useCategories';

interface BudgetEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: BudgetFormData) => Promise<void>;
  budget?: Budget | null;
  isEditing?: boolean;
  categories: Category[];
  existingBudgets: Budget[];
}

/**
 * Modal para criar e editar orçamentos por categoria
 */
export const BudgetEditModal = ({
  isOpen,
  onClose,
  onSubmit,
  budget,
  isEditing = false,
  categories,
  existingBudgets,
}: BudgetEditModalProps) => {
  const [formData, setFormData] = useState<BudgetFormData>({
    category_id: '',
    amount: 0,
    period: 'monthly',
  });
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{
    category_id?: string;
    amount?: string;
  }>({});

  // Preencher formulário quando estiver editando
  useEffect(() => {
    if (isEditing && budget) {
      setFormData({
        category_id: budget.category_id,
        amount: budget.amount,
        period: budget.period,
      });
    } else {
      setFormData({
        category_id: '',
        amount: 0,
        period: 'monthly',
      });
    }
    setErrors({});
  }, [isEditing, budget, isOpen]);

  /**
   * Valida o formulário
   */
  const validateForm = (): boolean => {
    const newErrors: typeof errors = {};

    if (!formData.category_id) {
      newErrors.category_id = 'Selecione uma categoria';
    } else if (!isEditing) {
      // Verificar se já existe orçamento para esta categoria
      const existingBudget = existingBudgets.find(
        b => b.category_id === formData.category_id
      );
      if (existingBudget) {
        newErrors.category_id = 'Já existe um orçamento para esta categoria';
      }
    }

    if (!formData.amount || formData.amount <= 0) {
      newErrors.amount = 'O valor deve ser maior que zero';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /**
   * Manipula o envio do formulário
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setSubmitError('');
    setIsSubmitting(true);
    try {
      await onSubmit(formData);
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Não foi possível salvar o orçamento.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Manipula o fechamento do modal
   */
  const handleClose = () => {
    if (!isSubmitting) {
      onClose();
    }
  };

  /**
   * Filtra categorias disponíveis (remove as que já têm orçamento)
   */
  const getAvailableCategories = () => {
    if (isEditing) {
      return categories;
    }
    
    const usedCategoryIds = existingBudgets.map(b => b.category_id);
    return categories.filter(cat => !usedCategoryIds.includes(cat.id));
  };

  const availableCategories = getAvailableCategories();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) handleClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-4 sm:max-w-md sm:p-6">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Editar orçamento' : 'Novo orçamento'}
          </DialogTitle>
          <DialogDescription>Defina um limite de gastos por categoria.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Categoria */}
          <div className="space-y-3">
            <Label htmlFor="category" className="text-sm font-medium text-foreground">
              Categoria
            </Label>
            <Select
              value={formData.category_id}
              onValueChange={(value) => {
                setFormData(prev => ({ ...prev, category_id: value }));
                if (errors.category_id) {
                  setErrors(prev => ({ ...prev, category_id: undefined }));
                }
              }}
              disabled={isSubmitting || isEditing}
            >
              <SelectTrigger id="category" className={`h-11 ${
                errors.category_id ? 'border-destructive' : ''
              }`}>
                <SelectValue placeholder="Selecione uma categoria" />
              </SelectTrigger>
              <SelectContent>
                {availableCategories.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground text-center">
                    {isEditing 
                      ? 'Nenhuma categoria disponível'
                      : 'Todas as categorias já possuem orçamento'
                    }
                  </div>
                ) : (
                  availableCategories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            {errors.category_id && (
              <p className="text-sm text-destructive">{errors.category_id}</p>
            )}
          </div>

          {/* Valor do Orçamento */}
          <div className="space-y-3">
            <Label htmlFor="amount" className="text-sm font-medium text-foreground">
              Valor do Orçamento
            </Label>
            <MoneyInput id="amount" value={formData.amount} disabled={isSubmitting}
              onChange={(amount) => {
                setFormData(prev => ({ ...prev, amount }));
                setErrors(prev => ({ ...prev, amount: undefined }));
              }} />
            {errors.amount && <p className="text-sm text-destructive">{errors.amount}</p>}
          </div>

          {/* Período */}
          <div className="space-y-3">
            <Label className="text-sm font-medium text-foreground">
              Período
            </Label>
            <Select
              value={formData.period}
              onValueChange={(value: 'monthly' | 'yearly') => 
                setFormData(prev => ({ ...prev, period: value }))
              }
              disabled={isSubmitting}
            >
              <SelectTrigger id="period" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">
                  <div className="flex flex-col">
                    <span>Mensal</span>
                    <span className="text-xs text-muted-foreground">
                      Orçamento renovado todo mês
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="yearly">
                  <div className="flex flex-col">
                    <span>Anual</span>
                    <span className="text-xs text-muted-foreground">
                      Orçamento renovado todo ano
                    </span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || availableCategories.length === 0}
              className="flex-1"
            >
              {isSubmitting ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  {isEditing ? 'Atualizando...' : 'Criando...'}
                </div>
              ) : (
                isEditing ? 'Atualizar Orçamento' : 'Criar Orçamento'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};