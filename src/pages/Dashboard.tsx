import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Plus, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Calendar,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Settings,
  ChevronDown,
  Ellipsis,
  PiggyBank,
  Repeat,
  Wallet,
  BarChart3,
  Download,
  Target,
  Menu,
  Upload,
  Info,
  Tag,
  CreditCard,
  KeyRound,
  AlertTriangle
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { BUDGETS_QUERY_KEY } from "@/hooks/useBudgets";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator
} from "@/components/ui/dropdown-menu";
import { format, startOfMonth, addMonths, subMonths } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuth } from "@/hooks/useAuth";
import { useTransactions, Transaction, transactionMonth } from "@/hooks/useTransactions";
import { useSubscriptions, SubscriptionFormData } from "@/hooks/useSubscriptions";
import TransactionForm from "@/components/TransactionForm";
import TransactionList from "@/components/TransactionList";
import { CategoryManager } from "@/components/CategoryManager";
import { BudgetManager } from "@/components/BudgetManager";
import { GoalManager } from "@/components/GoalManager";
import { TagManager } from "@/components/TagManager";
import { SubscriptionManager } from "@/components/SubscriptionManager";
import { ApiTokenManager } from "@/components/ApiTokenManager";
import { CardManager } from "@/components/CardManager";
import { useCards } from "@/hooks/useCards";
import MonthlyEvolutionChart from "@/components/charts/MonthlyEvolutionChart";
import CategoryPieChart from "@/components/charts/CategoryPieChart";
import TransactionFiltersComponent from "@/components/filters/TransactionFilters";
import { useTransactionFilters } from "@/hooks/useTransactionFilters";
import { useGoals } from "@/hooks/useGoals";
import { useTheme } from "@/contexts/ThemeContext";
import ExportModal from "@/components/ExportModal";
import RecurringUpdateModal from "@/components/RecurringUpdateModal";
import { ImportModal } from "@/components/ImportModal";
import BalanceDetailModal from "@/components/BalanceDetailModal";
import { SavingsCard } from "@/components/SavingsCard";
import { DashboardBudgetsCard } from "@/components/DashboardBudgetsCard";
import { useReserve } from "@/hooks/useReserve";
import { savingsBalanceThroughMonth, freeBalance } from "@/lib/savings";

type TransactionFormData = Omit<Transaction, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'tags'> & {
  tag_ids?: string[];
  installments?: number;
};

const Dashboard = () => {
  const { theme } = useTheme();
  const actualTheme = theme === 'system' ? 
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : 
    theme;
  const [currentDate, setCurrentDate] = useState(new Date());
  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [showBudgetManager, setShowBudgetManager] = useState(false);
  const [showGoalManager, setShowGoalManager] = useState(false);
  const [createGoalOnOpen, setCreateGoalOnOpen] = useState(false);
  const [createBudgetOnOpen, setCreateBudgetOnOpen] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [showSubscriptionManager, setShowSubscriptionManager] = useState(false);
  const [showApiTokenManager, setShowApiTokenManager] = useState(false);
  const [showCardManager, setShowCardManager] = useState(false);
  const { cards, summary: cardSummaries } = useCards(format(currentDate, 'yyyy-MM'));
  const reserve = useReserve();
  const activeCardSummaries = useMemo(() => {
    return cardSummaries.filter(c => c.is_active !== false);
  }, [cardSummaries]);
  const totalOpenInvoices = useMemo(() => {
    return activeCardSummaries
      .filter(c => c.shared_with_parent !== true)
      .reduce((sum, c) => sum + (c.current_invoice?.total || 0), 0);
  }, [activeCardSummaries]);
  const closingSoonCards = useMemo(() => {
    return activeCardSummaries.filter(c => c.closing_soon);
  }, [activeCardSummaries]);
  const todayKeyStr = format(new Date(), 'yyyy-MM-dd');
  const [closingAlertDismissed, setClosingAlertDismissed] = useState(() => {
    try {
      return typeof window !== 'undefined' && sessionStorage.getItem(`finansaas_dismiss_closing_${format(new Date(), 'yyyy-MM-dd')}`) === '1';
    } catch {
      return false;
    }
  });

  const handleDismissClosingAlert = (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      sessionStorage.setItem(`finansaas_dismiss_closing_${todayKeyStr}`, '1');
    } catch {}
    setClosingAlertDismissed(true);
  };
  const [showCharts, setShowCharts] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [recurringUpdateModal, setRecurringUpdateModal] = useState<{
    isOpen: boolean;
    transactionData?: TransactionFormData;
    fieldName?: string;
  }>({ isOpen: false });
  const [balanceDetailModal, setBalanceDetailModal] = useState<{
    isOpen: boolean;
    type: 'monthly' | 'accumulated';
  }>({ isOpen: false, type: 'monthly' });

  const { user, signOut, resendConfirmation } = useAuth();
  const { toast } = useToast();
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const navigate = useNavigate();

  const handleResendConfirmation = async () => {
    setIsResendingEmail(true);
    try {
      const { error } = await resendConfirmation();
      if (error) {
        toast({
          title: "Erro ao reenviar",
          description: error.message || "Não foi possível reenviar o email de confirmação.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Email enviado!",
          description: "Enviamos um novo link de confirmação para o seu email.",
        });
      }
    } catch (err: unknown) {
      toast({
        title: "Erro",
        description: err instanceof Error ? err.message : "Erro ao reenviar email.",
        variant: "destructive",
      });
    } finally {
      setIsResendingEmail(false);
    }
  };
  const { transactions, loading, dataUpdatedAt, isError: transactionsError, addTransaction, addInstallments, updateTransaction, deleteTransaction, deleteMultipleTransactions, deleteInstallmentGroup, updateInstallmentGroup, deleteAllRecurringTransactions, updateAllRecurringTransactions, refetch } = useTransactions();
  const { subscriptions, loading: subscriptionsLoading, addSubscription, updateSubscription, deleteSubscription, ensureMonthlyTransactions, refetch: refetchSubscriptions } = useSubscriptions();

  const handleAddSubscription = async (data: SubscriptionFormData) => {
    const res = await addSubscription(data);
    const freshSubscriptions = await refetchSubscriptions();
    await ensureMonthlyTransactions(currentDate, 36, freshSubscriptions);
    await refetch();
    return res;
  };

  const handleUpdateSubscription = async (id: string, data: SubscriptionFormData) => {
    const res = await updateSubscription(id, data);
    const freshSubscriptions = await refetchSubscriptions();
    await ensureMonthlyTransactions(currentDate, 36, freshSubscriptions);
    await refetch();
    return res;
  };

  const goals = useGoals();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (dataUpdatedAt && user?.id) {
      void queryClient.invalidateQueries({ queryKey: [...BUDGETS_QUERY_KEY, user.id] });
    }
  }, [dataUpdatedAt, queryClient, user?.id]);
  
  // Hook para filtros avançados
  const {
    filters,
    filteredTransactions,
    isFiltersOpen,
    hasActiveFilters,
    activeFiltersCount,
    updateFilters,
    clearFilters,
    toggleFilters
  } = useTransactionFilters(transactions);

  const handleLogout = async () => {
    await signOut();
  };

  const handleAddTransaction = async (transactionData: TransactionFormData) => {
    if (transactionData.installments && transactionData.installments > 1 && transactionData.card_id) {
      await addInstallments({
        description: transactionData.description,
        amount: transactionData.amount,
        date: transactionData.date,
        type: transactionData.type,
        category: transactionData.category,
        status: transactionData.status,
        card_id: transactionData.card_id,
        payment_method: transactionData.payment_method || 'credit',
        installments: transactionData.installments,
      });
    } else {
      await addTransaction(transactionData);
    }
    setShowTransactionForm(false);
  };

  const haveSameTagIds = (currentTags: Transaction['tags'] = [], nextTagIds: string[] = []) => {
    const currentTagIds = currentTags.map(tag => tag.id).sort();
    const sortedNextTagIds = [...nextTagIds].sort();

    return (
      currentTagIds.length === sortedNextTagIds.length &&
      currentTagIds.every((tagId, index) => tagId === sortedNextTagIds[index])
    );
  };

  const handleEditTransaction = async (transactionData: TransactionFormData) => {
    if (editingTransaction) {
      console.log('Editando transação:', {
        editingTransaction,
        transactionData,
        is_recurring: editingTransaction.is_recurring,
        recurrence_group_id: editingTransaction.recurrence_group_id
      });
      
      // Se for uma transação recorrente e algum campo foi alterado, perguntar se quer atualizar todas
      if (editingTransaction.is_recurring && editingTransaction.recurrence_group_id) {
        const changedFields = [];
        
        if (editingTransaction.category !== transactionData.category) {
          changedFields.push('a categoria');
        }
        if (editingTransaction.description !== transactionData.description) {
          changedFields.push('a descrição');
        }
        if (editingTransaction.amount !== transactionData.amount) {
           changedFields.push('o valor');
         }
         if (editingTransaction.type !== transactionData.type) {
           changedFields.push('o tipo');
         }
         if (editingTransaction.date !== transactionData.date) {
           changedFields.push('a data');
         }
         if (editingTransaction.status !== transactionData.status) {
           changedFields.push('o status');
         }
         if (!haveSameTagIds(editingTransaction.tags, transactionData.tag_ids)) {
           changedFields.push('as tags');
         }
         if ((editingTransaction.card_id || null) !== (transactionData.card_id || null)) {
           changedFields.push('o cartão');
         }
        
        console.log('Campos alterados:', changedFields);
        
        if (changedFields.length > 0) {
          const fieldName = changedFields.length === 1 
            ? changedFields[0] 
            : changedFields.slice(0, -1).join(', ') + ' e ' + changedFields[changedFields.length - 1];
          
          console.log('Abrindo modal para confirmar atualização de todas as transações');
          setRecurringUpdateModal({
            isOpen: true,
            transactionData,
            fieldName
          });
          return;
        }
      }
      
      console.log('Atualizando apenas esta transação');
      // Remove campos de recorrência para evitar duplicação
      const { is_recurring, recurrence_type, recurrence_count, ...cleanData } = transactionData;
      await updateTransaction(editingTransaction.id, cleanData);
      setEditingTransaction(null);
    }
  };

  const handleRecurringUpdateConfirm = async () => {
    if (editingTransaction && recurringUpdateModal.transactionData) {
      console.log('Confirmando atualização de todas as transações recorrentes');
      const old = editingTransaction;
      const newData = recurringUpdateModal.transactionData;
      const updates: Partial<Transaction> & { tag_ids?: string[] } = {};
      const groupFields: Array<keyof Pick<Transaction, 'type' | 'description' | 'amount' | 'category' | 'status' | 'card_id' | 'payment_method'>> = ['type', 'description', 'amount', 'category', 'status', 'card_id', 'payment_method'];
      for (const field of groupFields) {
        if (newData[field] !== old[field]) {
          (updates as Record<string, any>)[field] = newData[field];
        }
      }
      if (!haveSameTagIds(old.tags, newData.tag_ids)) {
        updates.tag_ids = newData.tag_ids || [];
      }
      const dateChanged = newData.date !== old.date;
      await updateAllRecurringTransactions(editingTransaction, updates);
      if (dateChanged) {
        await updateTransaction(editingTransaction.id, { date: newData.date });
      }
      setEditingTransaction(null);
      setRecurringUpdateModal({ isOpen: false });
    }
  };

  const handleRecurringUpdateCancel = async () => {
    if (editingTransaction && recurringUpdateModal.transactionData) {
      console.log('Cancelando atualização de todas - atualizando apenas esta transação');
      // Remove campos de recorrência para evitar duplicação
      const { is_recurring, recurrence_type, recurrence_count, ...cleanData } = recurringUpdateModal.transactionData;
      console.log('Dados limpos para atualização individual:', cleanData);
      await updateTransaction(editingTransaction.id, cleanData);
      setEditingTransaction(null);
      setRecurringUpdateModal({ isOpen: false });
    }
  };

  const handleOpenEdit = (transaction: Transaction) => {
    setEditingTransaction(transaction);
  };

  // Competência do mês exibido: para cartão, é o mês da fatura (invoice_month)
  const displayedMonth = format(currentDate, "yyyy-MM");

  // Aplicar filtros avançados primeiro, depois filtro por mês (se não há filtro de data personalizado)
  const currentMonthTransactions = hasActiveFilters && (filters.dateStart || filters.dateEnd) 
    ? filteredTransactions // Se há filtro de data personalizado, usar apenas filtros avançados
    : filteredTransactions.filter(transaction => transactionMonth(transaction) === displayedMonth);

  const currentMonthSummaryTransactions = transactions.filter(
    transaction => transactionMonth(transaction) === displayedMonth
  );

  const selectedTagIds = filters.tagIds || [];
  const selectedTags = transactions
    .flatMap(transaction => transaction.tags || [])
    .filter((tag, index, allTags) => (
      selectedTagIds.includes(tag.id) &&
      allTags.findIndex(item => item.id === tag.id) === index
    ));
  const tagFilterSummary = currentMonthTransactions.reduce(
    (summary, transaction) => {
      if (transaction.type === "income") {
        summary.income += transaction.amount;
      } else {
        summary.expenses += transaction.amount;
      }
      return summary;
    },
    { income: 0, expenses: 0 }
  );
  const tagFilterBalance = tagFilterSummary.income - tagFilterSummary.expenses;

  // Calcular totais do mês (TODAS as transações do mês, pagas e pendentes)
  const monthlyIncome = currentMonthSummaryTransactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyExpenses = currentMonthSummaryTransactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + t.amount, 0);

  const monthlyNet = monthlyIncome - monthlyExpenses;

  const calculatePreviousMonthBalance = () => {
    return transactions
      .filter(transaction => {
        return transaction.status === "paid" && transactionMonth(transaction) < displayedMonth;
      })
      .reduce((sum, transaction) => (
        transaction.type === "income"
          ? sum + transaction.amount
          : sum - transaction.amount
      ), 0);
  };

  const previousMonthBalance = calculatePreviousMonthBalance();
  const displayedMonthStart = startOfMonth(currentDate);
  const realCurrentMonthStart = startOfMonth(new Date());
  const isFutureMonth = displayedMonthStart > realCurrentMonthStart;
  const monthlyBalance = isFutureMonth ? monthlyNet : previousMonthBalance + monthlyNet;

  // Calcular saldo atual considerando apenas lançamentos confirmados até o mês exibido
  const calculateCurrentBalance = () => {
    const allPaidTransactions = transactions.filter(t => t.status === "paid");

    return allPaidTransactions
      .filter(transaction => transactionMonth(transaction) <= displayedMonth)
      .reduce((sum, transaction) => (
        transaction.type === "income"
          ? sum + transaction.amount
          : sum - transaction.amount
      ), 0);
  };

  const reserveMovements = reserve.data?.movements ?? [];
  const goalMovements = goals.data?.movements ?? [];
  const reserveDeduction = savingsBalanceThroughMonth(reserveMovements, displayedMonth);
  const goalDeduction = savingsBalanceThroughMonth(goalMovements, displayedMonth);
  const balanceReady = !!(reserve.data && goals.data && !loading && !transactionsError);
  const balanceError = transactionsError || (!reserve.data && reserve.isError) || (!goals.data && goals.isError);
  const paidTransactionBalance = calculateCurrentBalance();
  const accumulatedBalance = freeBalance(paidTransactionBalance, reserveDeduction, goalDeduction);

  const navigateMonth = (direction: "prev" | "next") => {
    setCurrentDate(prev => 
      direction === "prev" ? subMonths(prev, 1) : addMonths(prev, 1)
    );
  };

  useEffect(() => {
    const syncSubscriptions = async () => {
      if (subscriptions.length === 0) return;
      const createdCount = await ensureMonthlyTransactions(currentDate, 36);
      if (createdCount > 0) {
        await refetch();
      }
    };

    syncSubscriptions();
  }, [subscriptions, currentDate, ensureMonthlyTransactions, refetch]);

  const openGoals = (create = false) => {
    setCreateGoalOnOpen(create);
    setShowGoalManager(true);
  };

  const openBudgets = (create = false) => {
    setCreateBudgetOnOpen(create);
    setShowBudgetManager(true);
  };

  const mainActions = [
    { label: 'Gráficos', icon: BarChart3, run: () => setShowCharts((value) => !value) },
    { label: 'Metas', icon: Target, run: () => openGoals() },
    { label: 'Orçamentos', icon: PiggyBank, run: () => openBudgets() },
    { label: 'Assinaturas', icon: Repeat, run: () => setShowSubscriptionManager(true) },
    { label: 'Cartões', icon: CreditCard, run: () => setShowCardManager(true) },
  ];
  const moreActions = [
    { label: 'Importar', icon: Upload, run: () => setShowImportModal(true) },
    { label: 'Exportar', icon: Download, run: () => setShowExportModal(true) },
    { label: 'Categorias', icon: Settings, run: () => setShowCategoryManager(true) },
    { label: 'Tags', icon: Tag, run: () => setShowTagManager(true) },
    { label: 'API', icon: KeyRound, run: () => setShowApiTokenManager(true) },
    { label: 'Configurações', icon: Settings, run: () => navigate('/settings') },
  ];
  const summaries = [
    { label: 'Receitas', icon: TrendingUp, value: monthlyIncome, color: 'text-primary', type: null },
    { label: 'Despesas', icon: TrendingDown, value: monthlyExpenses, color: 'text-destructive', type: null },
    { label: 'Balanço do Mês', icon: DollarSign, value: monthlyBalance, color: monthlyBalance >= 0 ? 'text-primary' : 'text-destructive', type: 'monthly' },
    { label: 'Saldo Atual', icon: Wallet, value: accumulatedBalance, color: accumulatedBalance >= 0 ? 'text-primary' : 'text-destructive', type: 'accumulated' },
  ] as const;

  return (
    <div className="min-h-screen bg-background">
      {user && !user.email_verified_at && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-3 sm:px-6 py-2.5 text-sm text-amber-900 dark:text-amber-200">
          <div className="container mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="font-medium">Confirme seu email para proteger sua conta</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={isResendingEmail}
              onClick={handleResendConfirmation}
              className="h-7 text-xs border-amber-500/30 hover:bg-amber-500/20 bg-background/50"
            >
              {isResendingEmail ? "Enviando..." : "Reenviar email"}
            </Button>
          </div>
        </div>
      )}
      <header className="border-b bg-card">
        <div className="container mx-auto flex items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <img src={actualTheme === 'dark' ? '/logo_branca.png' : '/logo_preta.png'} alt="FinanSaaS" className="h-9 w-auto sm:h-10" />
          <div className="flex shrink-0 items-center gap-1.5">
            <nav aria-label="Navegação principal" className="hidden items-center gap-1 lg:flex">
              {mainActions.map(({ label, icon: Icon, run }) => (
                <Button key={label} size="sm" variant={label === 'Gráficos' && showCharts ? 'default' : 'ghost'}
                  aria-pressed={label === 'Gráficos' ? showCharts : undefined} onClick={run} className="gap-1.5 px-2.5">
                  <Icon className="size-4" />{label}
                </Button>
              ))}
            </nav>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" aria-label="Mais opções" className="hidden gap-1.5 lg:inline-flex">
                  <Ellipsis className="size-4" />Mais<ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {moreActions.map(({ label, icon: Icon, run }) => (
                  <DropdownMenuItem key={label} onSelect={run}><Icon className="mr-2 size-4" />{label}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Abrir menu" className="size-9 lg:hidden"><Menu className="size-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] w-52 overflow-y-auto [&_[role=menuitem]]:min-h-9">
                {mainActions.map(({ label, icon: Icon, run }) => (
                  <DropdownMenuItem key={label} onSelect={run}><Icon className="mr-2 size-4" />{label === 'Gráficos' && showCharts ? 'Ocultar gráficos' : label}</DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                {moreActions.map(({ label, icon: Icon, run }) => (
                  <DropdownMenuItem key={label} onSelect={run}><Icon className="mr-2 size-4" />{label}</DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleLogout}><LogOut className="mr-2 size-4" />Sair</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={handleLogout} aria-label="Sair" className="hidden gap-1.5 lg:inline-flex">
              <LogOut className="size-4" />Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-6">
        <Card className="flex items-center gap-1.5 p-2 sm:gap-3 sm:px-4" aria-label="Mês de referência">
          <Button variant="ghost" size="icon" aria-label="Mês anterior" onClick={() => navigateMonth("prev")} className="size-8 shrink-0">
            <ChevronLeft className="size-4" />
          </Button>
          <h1 className="flex flex-1 items-center justify-center gap-2 text-center text-sm font-semibold capitalize sm:text-base">
            <Calendar className="hidden size-4 shrink-0 text-primary sm:block" />
            {format(currentDate, "MMMM 'de' yyyy", { locale: ptBR })}
          </h1>
          <Button variant="ghost" size="icon" aria-label="Próximo mês" onClick={() => navigateMonth("next")} className="size-8 shrink-0">
            <ChevronRight className="size-4" />
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCurrentDate(new Date())}>Hoje</Button>
        </Card>

        <div className={`grid grid-cols-2 items-start gap-2.5 sm:gap-4 ${activeCardSummaries.length > 0 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {summaries.map(({ label, icon: Icon, value, color, type }) => (
            <Card key={label} className="min-w-0 self-stretch">
              <CardHeader className="flex min-h-10 flex-row items-center gap-1.5 space-y-0 px-2.5 pb-1 pt-2.5 sm:px-3.5 sm:pt-3">
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-md bg-muted ${color}`}>
                  <Icon className="size-3.5" />
                </span>
                <CardTitle className="flex-1 text-xs font-medium leading-tight text-muted-foreground min-[375px]:whitespace-nowrap sm:text-sm">{label}</CardTitle>
                {type && (
                  <Button variant="ghost" size="icon" className="size-6 shrink-0" aria-label={`Ver detalhes de ${label}`}
                    disabled={type === 'accumulated' && !balanceReady}
                    onClick={() => setBalanceDetailModal({ isOpen: true, type })}><Info className="size-3.5" /></Button>
                )}
              </CardHeader>
              <CardContent className="space-y-0.5 px-2.5 pb-2.5 sm:px-3.5 sm:pb-3">
                <p className="break-words text-base font-semibold leading-tight tabular-nums sm:text-xl" aria-live={type === 'accumulated' ? 'polite' : undefined}>
                  {type === 'accumulated' && !balanceReady ? '—' : formatCurrency(value)}
                </p>
                <p className="min-h-4 text-xs text-muted-foreground">
                  {type === 'accumulated' && (balanceReady ? 'Livre' : balanceError ? 'Indisponível' : 'Carregando…')}
                </p>
              </CardContent>
            </Card>
          ))}

          {activeCardSummaries.length > 0 && (
            <Card className="col-span-2 min-w-0 self-stretch lg:col-span-1">
              <CardHeader className="px-2.5 pb-1 pt-2.5 sm:px-3.5 sm:pt-3">
                <Button variant="ghost" onClick={() => setShowCardManager(true)}
                  className="h-6 w-fit gap-1.5 p-0 text-xs font-medium text-muted-foreground sm:text-sm">
                  <span className="flex size-6 items-center justify-center rounded-md bg-muted text-primary"><CreditCard className="size-3.5" /></span>
                  Faturas do Mês
                </Button>
              </CardHeader>
              <CardContent className="space-y-2 px-2.5 pb-2.5 sm:px-3.5 sm:pb-3">
                <div>
                  <div className="break-words text-base font-semibold leading-tight tabular-nums sm:text-xl">
                    {formatCurrency(totalOpenInvoices)}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {activeCardSummaries.length} {activeCardSummaries.length === 1 ? 'cartão ativo' : 'cartões ativos'}
                  </p>
                </div>

                {!closingAlertDismissed && closingSoonCards.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="pt-2 border-t border-border/60 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        Aviso de fechamento
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleDismissClosingAlert}
                        className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground"
                        title="Ocultar hoje"
                      >
                        Ocultar
                      </Button>
                    </div>
                    <div className="space-y-1">
                      {closingSoonCards.map((card) => {
                        const isToday = card.days_until_closing === 0;
                        return (
                          <div
                            key={card.id}
                            className={`flex items-center justify-between px-2 py-1 rounded text-[11px] ${
                              isToday
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold border border-amber-500/30'
                                : 'bg-muted/60 text-muted-foreground'
                            }`}
                          >
                            <span className="truncate mr-1">{card.name}</span>
                            <span className="shrink-0 whitespace-nowrap font-medium">
                              {isToday
                                ? 'Fecha hoje'
                                : `Fecha em ${card.days_until_closing} ${card.days_until_closing === 1 ? 'dia' : 'dias'}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        <SavingsCard reserve={reserve} goals={goals} onViewGoals={() => openGoals()} onNewGoal={() => openGoals(true)} />
        <DashboardBudgetsCard month={displayedMonth} onView={() => openBudgets()} onCreate={() => openBudgets(true)} />

        {/* Seção de Gráficos */}
        {showCharts && (
          <div className="space-y-4 sm:space-y-6">
            <div className="grid gap-4 sm:gap-6 grid-cols-1 xl:grid-cols-2">
              <MonthlyEvolutionChart transactions={transactions} />
              <CategoryPieChart 
                transactions={currentMonthTransactions} 
                type="expense" 
                title="Despesas por Categoria"
              />
            </div>
            <div className="grid gap-4 sm:gap-6 grid-cols-1 xl:grid-cols-2">
              <CategoryPieChart 
                transactions={currentMonthTransactions} 
                type="income" 
                title="Receitas por Categoria"
              />
            </div>
          </div>
        )}

        {/* Botão Adicionar Transação */}
        <div className="flex justify-center mb-4 sm:mb-6 px-3 sm:px-0">
          <Button
            onClick={() => setShowTransactionForm(true)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 sm:px-8 sm:py-3 rounded-lg font-medium transition-all duration-200 hover:scale-105 shadow-lg hover:shadow-xl flex items-center gap-2 sm:gap-3 text-sm sm:text-base h-10 sm:h-12 w-full sm:w-auto max-w-xs sm:max-w-none"
          >
            <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
            Nova Transação
          </Button>
        </div>

        {/* Filtros Avançados */}
        <TransactionFiltersComponent
          filters={filters}
          onFiltersChange={updateFilters}
          onClearFilters={clearFilters}
          isOpen={isFiltersOpen}
          onToggle={toggleFilters}
          activeFiltersCount={activeFiltersCount}
          transactions={transactions}
        />

        {selectedTagIds.length > 0 && (
          <Card className="border-0 shadow-sm bg-card">
            <CardHeader className="pb-3 px-4 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <CardTitle className="text-base sm:text-lg font-medium text-foreground flex items-center gap-2">
                    <Tag className="w-4 h-4 sm:w-5 sm:h-5 text-primary" />
                    {selectedTagIds.length === 1 ? "Total da Tag" : "Total das Tags"}
                  </CardTitle>
                  <CardDescription className="mt-2 flex min-w-0 flex-wrap gap-2 [overflow-wrap:anywhere]">
                    {selectedTags.length > 0 ? (
                      selectedTags.map(tag => (
                        <Badge
                          key={tag.id}
                          variant="outline"
                          style={{
                            backgroundColor: tag.color + '15',
                            borderColor: tag.color + '40',
                            color: tag.color
                          }}
                        >
                          {tag.name}
                        </Badge>
                      ))
                    ) : (
                      <span>{selectedTagIds.length} tag{selectedTagIds.length > 1 ? "s" : ""} selecionada{selectedTagIds.length > 1 ? "s" : ""}</span>
                    )}
                  </CardDescription>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <div className={`whitespace-nowrap text-2xl font-semibold ${tagFilterBalance >= 0 ? 'text-primary' : 'text-destructive'}`}>
                    {formatCurrency(tagFilterBalance)}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {currentMonthTransactions.length} {currentMonthTransactions.length === 1 ? "transação" : "transações"} no filtro atual
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="px-4 sm:px-6 pb-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-primary/10 p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Receitas com {selectedTagIds.length === 1 ? "a tag" : "as tags"}
                  </p>
                  <p className="mt-1 whitespace-nowrap text-lg font-semibold text-primary">
                    {formatCurrency(tagFilterSummary.income)}
                  </p>
                </div>
                <div className="rounded-lg bg-destructive/10 p-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Despesas com {selectedTagIds.length === 1 ? "a tag" : "as tags"}
                  </p>
                  <p className="mt-1 whitespace-nowrap text-lg font-semibold text-destructive">
                    {formatCurrency(tagFilterSummary.expenses)}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Lista de Transações */}
        <Card className="border-0 shadow-sm bg-card">
          <CardHeader className="pb-4 px-4 sm:px-6">
            <CardTitle className="text-lg sm:text-xl font-medium text-foreground">
              {hasActiveFilters ? 'Transações Filtradas' : 'Transações do Mês'}
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              {currentMonthTransactions.length} transação(ões) {hasActiveFilters ? 'encontrada(s)' : 'registrada(s)'}
              {hasActiveFilters && (
                <span className="ml-2 text-primary font-medium">
                  ({activeFiltersCount} filtro{activeFiltersCount > 1 ? 's' : ''} ativo{activeFiltersCount > 1 ? 's' : ''})
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4 sm:px-6">
            {loading ? (
              <div className="flex justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
              </div>
            ) : (
              <TransactionList
                transactions={currentMonthTransactions}
                onDelete={deleteTransaction}
                onDeleteInstallmentGroup={deleteInstallmentGroup}
                onUpdate={updateTransaction}
                onEdit={handleOpenEdit}
                onDeleteAllRecurring={deleteAllRecurringTransactions}
                onDeleteMultiple={deleteMultipleTransactions}
                onTagFilter={(tagId) => {
                  if (tagId) {
                    updateFilters({ ...filters, tagIds: [tagId] });
                  } else {
                    const newFilters = { ...filters };
                    delete newFilters.tagIds;
                    updateFilters(newFilters);
                  }
                }}
                selectedTagId={filters.tagIds && filters.tagIds.length === 1 ? filters.tagIds[0] : null}
              />
            )}
          </CardContent>
        </Card>
      </main>

      {/* Modal de Nova Transação */}
      {showTransactionForm && (
        <TransactionForm
          onSubmit={handleAddTransaction}
          onClose={() => setShowTransactionForm(false)}
        />
      )}

      {/* Modal de Edição de Transação */}
      {editingTransaction && (
        <TransactionForm
          initialData={editingTransaction}
          onSubmit={handleEditTransaction}
          onClose={() => setEditingTransaction(null)}
          isEditing={true}
        />
      )}

      {/* Modal de Exportação */}
      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        transactions={transactions}
      />

      {/* Modal de Importação */}
      <ImportModal
        open={showImportModal}
        onOpenChange={setShowImportModal}
      />

      {/* Gerenciador de Categorias */}
      {showCategoryManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto max-h-[90dvh] overflow-auto overscroll-contain px-4 sm:px-6 py-6">
            <CategoryManager onBack={() => {
              setShowCategoryManager(false);
              void queryClient.invalidateQueries({ queryKey: [...BUDGETS_QUERY_KEY, user?.id] });
            }} />
          </div>
        </div>
      )}

      {/* Gerenciador de Orçamentos */}
      {showBudgetManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto h-dvh overflow-auto overscroll-contain px-3 py-4 sm:px-6">
            <BudgetManager month={displayedMonth} createOnOpen={createBudgetOnOpen} onBack={() => setShowBudgetManager(false)} />
          </div>
        </div>
      )}

      {/* Gerenciador de Metas */}
      {showGoalManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto h-dvh overflow-auto overscroll-contain px-3 py-4 sm:px-6">
            <GoalManager createOnOpen={createGoalOnOpen} onBack={() => setShowGoalManager(false)} />
          </div>
        </div>
      )}

      {/* Gerenciador de Tags */}
      {showTagManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto max-h-[90dvh] overflow-auto overscroll-contain px-4 sm:px-6 py-6">
            <TagManager onBack={() => setShowTagManager(false)} />
          </div>
        </div>
      )}

      {/* Gerenciador de Assinaturas */}
      {showSubscriptionManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto max-h-[90dvh] overflow-auto overscroll-contain px-4 sm:px-6 py-6">
            <SubscriptionManager
              onBack={() => setShowSubscriptionManager(false)}
              subscriptions={subscriptions}
              loading={subscriptionsLoading}
              cards={cards}
              addSubscription={handleAddSubscription}
              updateSubscription={handleUpdateSubscription}
              deleteSubscription={deleteSubscription}
            />
          </div>
        </div>
      )}

      {/* Gerenciador de Tokens da API */}
      {showApiTokenManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto max-h-[90dvh] overflow-auto overscroll-contain px-4 sm:px-6 py-6">
            <ApiTokenManager onBack={() => setShowApiTokenManager(false)} />
          </div>
        </div>
      )}

      {/* Gerenciador de Cartões de Crédito */}
      {showCardManager && (
        <div className="fixed inset-0 z-50 bg-background">
          <div className="container mx-auto max-h-[90dvh] overflow-auto overscroll-contain px-4 sm:px-6 py-6">
            <CardManager onBack={() => setShowCardManager(false)} />
          </div>
        </div>
      )}

      {/* Modal de Confirmação para Transações Recorrentes */}
      <RecurringUpdateModal
        isOpen={recurringUpdateModal.isOpen}
        onConfirm={handleRecurringUpdateConfirm}
        onCancel={handleRecurringUpdateCancel}
        fieldName={recurringUpdateModal.fieldName || ''}
      />

      {/* Modal de Detalhamento do Balanço */}
      <BalanceDetailModal
        isOpen={balanceDetailModal.isOpen && (balanceDetailModal.type === 'monthly' || balanceReady)}
        onClose={() => setBalanceDetailModal({ isOpen: false, type: 'monthly' })}
        type={balanceDetailModal.type}
        transactions={transactions}
        currentDate={currentDate}
        monthlyIncome={monthlyIncome}
        monthlyExpenses={monthlyExpenses}
        monthlyBalance={monthlyBalance}
        accumulatedBalance={accumulatedBalance}
        paidTransactionBalance={paidTransactionBalance}
        reserveDeduction={reserveDeduction}
        goalDeduction={goalDeduction}
        goalMovements={goalMovements}
        reserveMovements={reserveMovements}
        previousMonthBalance={isFutureMonth ? 0 : previousMonthBalance}
      />
    </div>
  );
};

export default Dashboard;
