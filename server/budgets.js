import { toCents } from "./money.js";

export function registerBudgetRoutes(app, { db, requireUser, requireSession, withInvoiceMonth }) {
  const listBudgets = db.prepare(`
    SELECT budgets.*, categories.name AS category_name FROM budgets
    JOIN categories ON categories.id = budgets.category_id AND categories.user_id = budgets.user_id
    WHERE budgets.user_id = ?
  `);
  const expenses = db.prepare(`
    SELECT amount, category, date, card_id FROM transactions
    WHERE user_id = ? AND type = 'expense' AND status IN ('paid', 'pending') AND date >= ? AND date < ?
  `);

  const read = db.transaction((userId, month) => {
    const budgets = listBudgets.all(userId);
    if (!budgets.length) return [];

    const year = month.slice(0, 4);
    const yearly = budgets.some((budget) => budget.period === "yearly");
    const firstMonth = yearly ? `${year}-01` : month;
    const previousMonth = new Date(`${firstMonth}-01T00:00:00Z`);
    previousMonth.setUTCMonth(previousMonth.getUTCMonth() - 1);
    const end = yearly ? `${year}-12-32` : `${month}-32`;
    const eligible = new Set(budgets.map((budget) => budget.category_name));
    const monthTotals = new Map();
    const yearTotals = new Map();

    // Include purchases from the preceding month that close in the reference period.
    for (const row of withInvoiceMonth(expenses.all(userId, previousMonth.toISOString().slice(0, 10), end))) {
      if (!eligible.has(row.category) || !row.invoice_month?.startsWith(`${year}-`)) continue;
      const cents = Math.abs(toCents(row.amount));
      if (!Number.isFinite(cents)) continue;
      yearTotals.set(row.category, (yearTotals.get(row.category) ?? 0) + cents);
      if (row.invoice_month === month) {
        monthTotals.set(row.category, (monthTotals.get(row.category) ?? 0) + cents);
      }
    }

    return budgets.map((budget) => {
      const totals = budget.period === "yearly" ? yearTotals : monthTotals;
      const spent = totals.get(budget.category_name) ?? 0;
      const limit = toCents(budget.amount);
      return {
        budget,
        spent: spent / 100,
        remaining: (limit - spent) / 100,
        percentage: limit > 0 ? (spent / limit) * 100 : 0,
        isOverBudget: spent > limit,
      };
    }).sort((a, b) => b.percentage - a.percentage || a.budget.category_name.localeCompare(b.budget.category_name, "pt-BR"));
  });

  app.get("/api/budgets/status", requireUser, requireSession, (req, res) => {
    const { month } = req.query;
    if (typeof month !== "string" || !/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ error: { message: "Informe um mês válido no formato AAAA-MM." } });
    }
    res.json({ month, statuses: read(req.user.id, month) });
  });
}
