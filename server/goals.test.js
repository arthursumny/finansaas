import assert from "node:assert/strict";
import test from "node:test";
import { startLegacyTestServer } from "./fixtures/legacy-test-server.js";
import { migrateGoalMovements } from "./goals.js";

test("metas migram de 4093749 e mantêm movimentos, saldo e status isolados por sessão", async (context) => {
  const legacyRows = {};
  const preservedTables = ["reserve_movements", "subscriptions", "cards", "transactions"];
  const { db, request, signup, query, createApiKey } = await startLegacyTestServer(context, (legacy) => {
    assert.equal(legacy.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'goal_movements'").get(), undefined);
    legacy.exec(`
      INSERT INTO users (id, email, password_hash) VALUES ('legacy', 'legacy@finansaas.local', 'unused');
      INSERT INTO goals (id, user_id, title, description, target_amount, current_amount, period, status, created_at, updated_at, completed_at)
      VALUES ('old-goal', 'legacy', 'Viagem', 'Férias', 50, 50.12, 'yearly', 'completed', '2025-01-05', '2025-02-10', '2025-02-10');
      INSERT INTO cards (id, user_id, name) VALUES ('old-card', 'legacy', 'Cartão');
      INSERT INTO subscriptions (id, user_id, type, description, amount, category, status, charge_day, start_date, card_id, payment_method)
      VALUES ('old-sub', 'legacy', 'expense', 'Streaming', 30, 'Lazer', 'pending', 7, '2025-01-01', 'old-card', 'credit');
      INSERT INTO transactions (id, user_id, type, description, amount, date, category, status, card_id)
      VALUES ('old-tx', 'legacy', 'expense', 'Internet', 60, '2025-01-07', 'Contas', 'paid', 'old-card');
      INSERT INTO reserve_movements (id, user_id, type, amount, date, created_at)
      VALUES ('old-reserve', 'legacy', 'deposit', 75012, '2025-01-05', '2025-01-05');
    `);
    for (const table of preservedTables) legacyRows[table] = legacy.prepare(`SELECT * FROM ${table}`).all();
  }, "schema-4093749.sql");

  const legacyGoal = db.prepare("SELECT * FROM goals WHERE id = 'old-goal'").get();
  assert.equal(legacyGoal.description, "Férias");
  assert.equal(legacyGoal.period, "yearly");
  assert.equal(legacyGoal.current_amount, 50.12);
  assert.equal(legacyGoal.completed_at, "2025-02-10");
  assert.equal(legacyGoal.updated_at, "2025-02-10");
  const oldMovements = () => db.prepare("SELECT type, amount, date, note FROM goal_movements WHERE goal_id = 'old-goal'").all();
  const expectedOpening = [{ type: "deposit", amount: 5012, date: "2025-02-10", note: "Saldo anterior à migração" }];
  assert.deepEqual(oldMovements(), expectedOpening);
  migrateGoalMovements(db);
  assert.deepEqual(oldMovements(), expectedOpening);
  for (const table of preservedTables) assert.deepEqual(db.prepare(`SELECT * FROM ${table}`).all(), legacyRows[table]);

  const { token, id: userId } = await signup("goal@finansaas.local");
  const { token: other } = await signup("goal-other@finansaas.local");
  const apiKey = createApiKey(userId);
  const read = (owner = token) => request("/goals", { token: owner });
  const empty = { goals: [], movements: [] };
  assert.deepEqual((await read()).body, empty);
  assert.deepEqual((await read(other)).body, empty);

  for (const [path, method] of [["/goals", "GET"], ["/goals/no/movements", "POST"], ["/goals/no/movements/no", "DELETE"]]) {
    assert.equal((await request(path, { method })).status, 401);
    assert.equal((await request(path, { method, apiKey })).status, 403);
  }
  assert.equal((await query(token, "goal_movements", "select")).status, 400);

  const created = await query(token, "goals", "insert", {
    values: { title: "Bicicleta", target_amount: 100, period: "custom", current_amount: 1000, completed_at: "2024-02-29", status: "completed" },
    single: true,
  });
  assert.equal(created.status, 200);
  const { id } = created.body.data;
  assert.equal(created.body.data.current_amount, 0);
  assert.equal(created.body.data.status, "active");
  assert.equal(created.body.data.completed_at, null);

  const filter = [{ column: "id", op: "eq", value: id }];
  const update = (values) => query(token, "goals", "update", { values, filters: filter, single: true });
  const movementPath = (goalId) => `/goals/${goalId}/movements`;
  const move = (body, owner = token, goalId = id) => request(movementPath(goalId), { method: "POST", token: owner, body });
  const remove = (movementId, owner = token, goalId = id) =>
    request(`${movementPath(goalId)}/${movementId}`, { method: "DELETE", token: owner });
  const readGoal = async () => (await read()).body.goals.find((goal) => goal.id === id);
  const deposit = { type: "deposit", amount: 100.075, date: "2024-02-29", note: "  Trabalho extra  " };
  const withdrawal = { type: "withdrawal", amount: 40.08, date: "2024-03-01" };

  for (const invalid of [
    { type: "transfer" }, { amount: 0 }, { amount: -1 }, { amount: 0.004 }, { amount: null },
    { amount: "10" }, { amount: Number.MAX_VALUE }, { date: "2025-02-29" }, { date: "2024-04-31" },
    { date: "2024-2-29" }, { date: "0000-01-01" }, { date: "2024-02-29T12:00:00Z" }, { note: 3 },
  ]) {
    assert.equal((await move({ ...deposit, ...invalid })).status, 400);
  }
  assert.equal((await move(deposit, other)).status, 404);
  assert.equal((await move(deposit, token, "old-goal")).status, 404);
  assert.equal((await move(deposit, token, "missing")).status, 404);
  assert.equal((await readGoal()).current_amount, 0);

  const saved = await move({ ...deposit, user_id: "legacy", goal_id: "old-goal" });
  assert.equal(saved.status, 201);
  const added = saved.body.movement;
  assert.equal(added.user_id, userId);
  assert.equal(added.goal_id, id);
  assert.equal(added.note, "Trabalho extra");
  assert.equal(added.amount, 100.08);
  const completed = await readGoal();
  assert.equal(completed.status, "completed");
  assert.ok(completed.completed_at);
  assert.equal(completed.current_amount, 100.08);

  const manual = await update({ current_amount: 500, completed_at: "2000-01-01" });
  assert.equal(manual.body.data.current_amount, 100.08);
  assert.equal(manual.body.data.completed_at, completed.completed_at);
  const raised = await update({ target_amount: 101 });
  assert.equal(raised.body.data.status, "active");
  assert.equal(raised.body.data.completed_at, null);
  assert.equal((await update({ target_amount: 100 })).body.data.status, "completed");

  const withdrawn = await move(withdrawal);
  assert.equal(withdrawn.status, 201);
  const withdrawalId = withdrawn.body.movement.id;
  assert.equal((await readGoal()).current_amount, 60);
  assert.equal((await readGoal()).status, "active");
  assert.equal((await readGoal()).completed_at, null);
  const afterWithdrawal = (await read()).body;
  const over = await move({ ...withdrawal, amount: 60.01 });
  assert.equal(over.status, 400);
  assert.match(over.body.error.message, /excede o saldo da meta/);
  assert.equal((await remove(added.id)).status, 400);
  assert.equal((await remove(added.id, other)).status, 404);
  assert.equal((await remove("missing")).status, 404);
  assert.equal((await remove(added.id, token, "old-goal")).status, 404);
  assert.deepEqual((await read(other)).body, empty);
  assert.deepEqual((await read()).body, afterWithdrawal);

  const concurrent = await Promise.all([move({ ...withdrawal, amount: 50 }), move({ ...withdrawal, amount: 50 })]);
  assert.deepEqual(concurrent.map(({ status }) => status).sort(), [201, 400]);
  assert.equal((await readGoal()).current_amount, 10);
  assert.equal((await remove(concurrent.find(({ status }) => status === 201).body.movement.id)).status, 200);
  assert.equal((await remove(withdrawalId)).status, 200);
  assert.equal((await readGoal()).current_amount, 100.08);
  assert.equal((await readGoal()).status, "completed");
  assert.equal((await update({ status: "paused" })).body.data.status, "paused");
  assert.equal((await remove(added.id)).status, 200);
  assert.equal((await readGoal()).current_amount, 0);
  assert.equal((await readGoal()).status, "paused");
  assert.equal((await update({ status: "cancelled" })).body.data.status, "cancelled");
  assert.equal((await move(deposit)).status, 201);
  assert.equal((await readGoal()).status, "cancelled");

  assert.equal((await query(other, "goals", "delete", { filters: filter })).body.data.length, 0);
  assert.equal((await query(token, "goals", "delete", { filters: filter })).body.data.length, 1);
  assert.deepEqual((await read()).body, empty);
  assert.equal(db.prepare("SELECT 1 FROM goal_movements WHERE goal_id = ?").get(id), undefined);
  assert.deepEqual(db.pragma("foreign_key_check"), []);
});
