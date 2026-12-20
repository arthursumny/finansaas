import assert from "node:assert/strict";
import test from "node:test";
import { startLegacyTestServer } from "./fixtures/legacy-test-server.js";

test("orçamentos usam a competência mensal e anual da fatura com sessão e isolamento", async (context) => {
  const { db, request, signup, query, createApiKey } = await startLegacyTestServer(context, () => {}, "schema-4093749.sql");
  const { token, id } = await signup("budget@finansaas.local");
  const { token: other, id: otherId } = await signup("budget-other@finansaas.local");
  const apiKey = createApiKey(id);
  const path = "/budgets/status";
  const read = (month, owner = token) => request(`${path}?month=${month}`, { token: owner });

  assert.equal((await request(path + "?month=2026-12")).status, 401);
  assert.equal((await request(path + "?month=2026-12", { apiKey })).status, 403);
  for (const month of ["2026-00", "2026-13", "2026-1", "0000-01", "2026-12-01", "2026-01&month=2026-02"]) {
    assert.equal((await read(month)).status, 400);
  }
  assert.equal((await request(path, { token })).status, 400);

  const categories = db.prepare("INSERT INTO categories (id, user_id, name, type) VALUES (?, ?, ?, 'expense')");
  categories.run("monthly", id, "Mensal teste");
  categories.run("yearly", id, "Anual teste");
  categories.run("other", otherId, "Mensal teste");
  const addBudget = async (owner, category, period, amount) => {
    const result = await query(owner, "budgets", "insert", { values: { category_id: category, amount, period } });
    assert.equal(result.status, 200, JSON.stringify(result.body));
  };
  await addBudget(token, "monthly", "monthly", 50);
  await addBudget(token, "yearly", "yearly", 100);
  await addBudget(other, "other", "monthly", 300);
  const addCard = db.prepare("INSERT INTO cards (id, user_id, name, closing_day, due_day) VALUES (?, ?, 'Cartão', 8, 15)");
  addCard.run("card", id);
  addCard.run("other-card", otherId);

  const expense = db.prepare(`
    INSERT INTO transactions (id, user_id, type, description, amount, date, category, status, card_id, payment_method)
    VALUES (?, ?, ?, 'Lançamento', ?, ?, ?, ?, ?, ?)
  `);
  let txId = 0;
  const buy = (owner, category, date, amount, card = null, status = "paid", type = "expense") =>
    expense.run(`tx-${++txId}`, owner, type, amount, date, category, status, card, card ? "credit" : "cash");
  buy(id, "Mensal teste", "2026-11-08", 10, "card");
  buy(id, "Mensal teste", "2026-11-09", 40.25, "card", "pending");
  buy(id, "Mensal teste", "2026-12-27", 35.5);
  buy(id, "Mensal teste", "2026-12-27", 200, null, "paid", "income");
  buy(id, "Mensal teste", "2026-12-29", 8, "card");
  buy(otherId, "Mensal teste", "2026-11-15", 111, "other-card");
  buy(id, "Anual teste", "2025-12-28", 22, "card");
  buy(id, "Anual teste", "2026-09-23", 29, null, "pending");
  buy(id, "Anual teste", "2026-12-08", 10, "card");
  buy(id, "Anual teste", "2026-12-09", 37, "card");

  const november = await read("2026-11");
  assert.equal(november.status, 200);
  assert.equal(november.body.statuses.find(({ budget }) => budget.category_id === "monthly").spent, 10);
  const december = await read("2026-12");
  assert.equal(december.status, 200);
  assert.equal(december.body.month, "2026-12");
  const [monthly, yearly] = december.body.statuses;
  assert.equal(monthly.budget.category_name, "Mensal teste");
  assert.equal(monthly.spent, 75.75);
  assert.equal(monthly.remaining, -25.75);
  assert.equal(monthly.percentage, 151.5);
  assert.equal(monthly.isOverBudget, true);
  assert.equal(yearly.budget.period, "yearly");
  assert.equal(yearly.spent, 61);
  const january = (await read("2027-01")).body.statuses;
  assert.equal(january.find(({ budget }) => budget.period === "monthly").spent, 8);
  assert.equal(january.find(({ budget }) => budget.period === "yearly").spent, 37);

  const otherDecember = (await read("2026-12", other)).body.statuses;
  assert.equal(otherDecember.length, 1);
  assert.equal(otherDecember[0].budget.category_id, "other");
  assert.equal(otherDecember[0].spent, 111);
});
