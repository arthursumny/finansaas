import assert from "node:assert/strict";
import test from "node:test";
import { startLegacyTestServer } from "./fixtures/legacy-test-server.js";

test("assinaturas migram, integram a fatura e preservam cobranças pagas e anteriores", async (context) => {
  context.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-19T12:00:00Z") });
  const { db, request, signup, query, createApiKey } = await startLegacyTestServer(context, (legacy) => {
    const columns = legacy.pragma("table_info(subscriptions)").map(({ name }) => name);
    assert.ok(!columns.includes("card_id") && !columns.includes("payment_method"));
    legacy.exec(`
      INSERT INTO users (id, email, password_hash) VALUES ('legacy', 'legacy@finansaas.local', 'unused');
      INSERT INTO subscriptions (id, user_id, type, description, amount, category, status, charge_day, start_date)
      VALUES ('legacy-sub', 'legacy', 'expense', 'Assinatura antiga', 23.45, 'Serviços', 'pending', 10, '2025-01-10');
    `);
  });

  const legacy = db.prepare("SELECT * FROM subscriptions WHERE id = 'legacy-sub'").get();
  assert.equal(legacy.description, "Assinatura antiga");
  assert.equal(legacy.amount, 23.45);
  assert.equal(legacy.start_date, "2025-01-10");
  assert.equal(legacy.card_id, null);
  assert.equal(legacy.payment_method, "cash");
  assert.ok(db.pragma("foreign_key_list(subscriptions)").some(
    (fk) => fk.from === "card_id" && fk.table === "cards" && fk.on_delete === "SET NULL"
  ));

  const { token, id } = await signup("subscription@finansaas.local");
  const { token: other, id: otherId } = await signup("subscription-other@finansaas.local");
  const apiKey = createApiKey(id);
  const filtersFor = (id) => [{ column: "id", op: "eq", value: id }];
  const insert = (owner, table, values, options) => query(owner, table, "insert", { values, single: true, options });
  const select = (owner, table, id) => query(owner, table, "select", { filters: filtersFor(id), single: true });
  const update = (id, values) => query(token, "subscriptions", "update", { values, filters: filtersFor(id), single: true });
  const createCard = (owner, name, isActive = true) => insert(owner, "cards", {
    name, is_active: isActive, limit_amount: 1000, closing_day: 8, due_day: 15,
  });
  const ownedCard = await createCard(token, "Meu cartão");
  const foreignCard = await createCard(other, "Cartão alheio");
  const inactiveCard = await createCard(token, "Cartão inativo", false);
  for (const result of [ownedCard, foreignCard, inactiveCard]) assert.equal(result.status, 200);
  const cardId = ownedCard.body.data.id;
  const foreignCardId = foreignCard.body.data.id;
  const inactiveCardId = inactiveCard.body.data.id;
  const subscriptionValues = {
    type: "expense", description: "Serviço mensal", amount: 29.905, category: "Serviços",
    status: "pending", charge_day: 20,
  };
  for (const invalidCardId of [foreignCardId, inactiveCardId]) {
    const rejected = await insert(token, "subscriptions", { ...subscriptionValues, card_id: invalidCardId });
    assert.equal(rejected.status, 400);
    assert.match(rejected.body.error.message, /Cartão inválido/);
  }

  const created = await insert(token, "subscriptions", { ...subscriptionValues, card_id: cardId });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const sub = created.body.data;
  assert.equal(sub.start_date, "2026-12-19");
  assert.equal(sub.amount, 29.91);
  assert.equal(sub.card_id, cardId);
  assert.equal(sub.payment_method, "credit");
  assert.equal((await update(sub.id, { card_id: foreignCardId })).status, 400);
  assert.equal((await select(token, "subscriptions", sub.id)).body.data.card_id, cardId);

  const cash = await insert(token, "subscriptions", { ...subscriptionValues, payment_method: "credit" });
  const income = await insert(token, "subscriptions", { ...subscriptionValues, type: "income", card_id: cardId });
  const otherSubscription = await insert(other, "subscriptions", subscriptionValues);
  for (const result of [cash, income, otherSubscription]) {
    assert.equal(result.status, 200);
    assert.equal(result.body.data.card_id, null);
    assert.equal(result.body.data.payment_method, "cash");
  }

  // Mesmo payload de um lançamento mensal gerado pelo hook.
  const occurrence = {
    type: sub.type, description: sub.description, amount: sub.amount, category: sub.category, date: "2026-12-20",
    status: "pending", is_subscription: true, subscription_id: sub.id,
    card_id: sub.card_id, payment_method: sub.payment_method,
  };
  const generated = await insert(token, "transactions", occurrence, { ignoreDuplicates: true });
  assert.equal(generated.status, 200, JSON.stringify(generated.body));
  const generatedId = generated.body.data.id;
  assert.equal((await select(token, "transactions", generatedId)).body.data.invoice_month, "2027-01");
  const invoice = await request(`/cards/${cardId}/invoice?month=2027-01`, { token });
  assert.equal(invoice.status, 200);
  assert.equal(invoice.body.total, 29.91);
  assert.equal(invoice.body.pending_total, 29.91);
  assert.deepEqual(invoice.body.transactions.map(({ id }) => id), [generatedId]);
  const summaries = await request("/cards/summary?reference_month=2027-01", { token });
  assert.equal(summaries.status, 200);
  assert.equal(summaries.body[0].current_invoice.total, 29.91);
  assert.equal(summaries.body[0].used_amount, 29.91);

  const seedOccurrence = db.prepare(`
    INSERT INTO transactions (id, user_id, type, description, amount, date, category, status, is_subscription, subscription_id)
    VALUES (?, ?, 'expense', 'Descrição histórica', 11, ?, 'Original', ?, 1, ?)
  `);
  seedOccurrence.run("paid-last-month", id, "2026-11-20", "paid", sub.id);
  seedOccurrence.run("paid-current-month", id, "2026-12-01", "paid", sub.id);
  seedOccurrence.run("paid-future", id, "2026-12-21", "paid", sub.id);
  seedOccurrence.run("past-pending", id, "2026-12-18", "pending", sub.id);
  seedOccurrence.run("today-pending", id, "2026-12-19", "pending", sub.id);
  seedOccurrence.run("future-pending", id, "2027-01-20", "pending", sub.id);
  seedOccurrence.run("same-user-other-sub", id, "2026-12-19", "pending", cash.body.data.id);
  seedOccurrence.run("other-user-other-sub", otherId, "2026-12-19", "pending", otherSubscription.body.data.id);
  seedOccurrence.run("other-user-same-link", otherId, "2027-02-20", "pending", sub.id);
  const list = () => db.prepare("SELECT * FROM transactions ORDER BY id").all();
  const historyIds = ["paid-last-month", "paid-current-month", "paid-future", "past-pending"];
  const preservedIds = [...historyIds, "same-user-other-sub", "other-user-other-sub", "other-user-same-link"];
  const preserved = list().filter((row) => preservedIds.includes(row.id));

  const revisedValues = { description: "Novo nome", type: "expense", amount: 48.57, category: "Nova categoria" };
  const revised = await update(sub.id, { ...revisedValues, card_id: cardId });
  assert.equal(revised.status, 200, JSON.stringify(revised.body));
  for (const row of list().filter((row) => !preservedIds.includes(row.id))) {
    for (const [field, value] of Object.entries(revisedValues)) assert.equal(row[field], value);
    assert.equal(row.card_id, cardId);
    assert.equal(row.payment_method, "credit");
    assert.equal(row.status, "pending");
  }
  assert.deepEqual(list().filter((row) => preservedIds.includes(row.id)), preserved);

  const switchToCash = await update(sub.id, { type: "income", payment_method: "cash" });
  assert.equal(switchToCash.status, 200);
  assert.equal(switchToCash.body.data.card_id, null);
  assert.equal(switchToCash.body.data.payment_method, "cash");
  for (const row of list().filter((row) => !preservedIds.includes(row.id))) {
    assert.equal(row.type, "income");
    assert.equal(row.card_id, null);
    assert.equal(row.payment_method, "cash");
  }

  const cancel = (id, auth = {}) => request(`/subscriptions/${id}/cancel`, { method: "POST", ...auth });
  assert.equal((await cancel(sub.id)).status, 401);
  assert.equal((await cancel(sub.id, { apiKey })).status, 403);
  assert.equal((await cancel("inexistente", { token })).status, 404);
  assert.equal((await cancel(otherSubscription.body.data.id, { token })).status, 404);
  assert.equal((await query(token, "subscriptions", "delete", { filters: filtersFor(sub.id) })).status, 403);

  const cancelled = await cancel(sub.id, { token });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.removed_occurrences, 3);
  assert.deepEqual(list(), preserved);
  assert.equal((await select(token, "subscriptions", sub.id)).body.data, null);
  assert.ok((await select(token, "subscriptions", cash.body.data.id)).body.data);
  assert.ok((await select(other, "subscriptions", otherSubscription.body.data.id)).body.data);
  assert.equal((await cancel(sub.id, { token })).status, 404);

  const stale = await insert(token, "transactions", { ...occurrence, date: "2027-04-20" }, { ignoreDuplicates: true });
  assert.equal(stale.status, 200);
  assert.equal(stale.body.data, null);
  assert.deepEqual(list(), preserved);
});
