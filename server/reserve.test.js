import assert from "node:assert/strict";
import test from "node:test";
import { startLegacyTestServer } from "./fixtures/legacy-test-server.js";

test("reserva migra o banco, exige sessão, isola usuários e mantém o saldo consistente", async (context) => {
  const { db, request, signup, query, createApiKey } = await startLegacyTestServer(context, (legacy) => {
    assert.equal(legacy.prepare("SELECT name FROM sqlite_schema WHERE name = 'reserve_movements'").get(), undefined);
    legacy.exec(`
      INSERT INTO users (id, email, password_hash) VALUES ('legacy', 'legacy@finansaas.local', 'unused');
      INSERT INTO transactions (id, user_id, type, description, amount, date, category, status)
      VALUES ('legacy-tx', 'legacy', 'income', 'Salário', 2000.50, '2025-01-10', 'Salário', 'paid');
    `);
  });
  assert.ok(db.prepare("SELECT name FROM sqlite_schema WHERE name = 'reserve_movements'").get());
  const legacyTransaction = db.prepare("SELECT * FROM transactions WHERE id = 'legacy-tx'").get();
  assert.equal(legacyTransaction.amount, 2000.50);
  assert.equal(legacyTransaction.status, "paid");

  const { token, id } = await signup("reserve@finansaas.local");
  const { token: other } = await signup("reserve-other@finansaas.local");
  const apiKey = createApiKey(id);
  const movementPath = "/reserve/movements";
  for (const [path, method] of [["/reserve", "GET"], [movementPath, "POST"], [`${movementPath}/id`, "DELETE"]]) {
    assert.equal((await request(path, { method })).status, 401);
    assert.equal((await request(path, { method, apiKey })).status, 403);
  }
  assert.equal((await query(token, "reserve_movements", "select")).status, 400);

  const deposit = { type: "deposit", amount: 100.075, date: "2024-02-29", note: "  Emergências  " };
  const move = (body, owner = token) => request(movementPath, { method: "POST", token: owner, body });
  const remove = (id, owner = token) => request(`${movementPath}/${id}`, { method: "DELETE", token: owner });
  const read = (owner = token) => request("/reserve", { token: owner });
  const initial = await read();
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body, { balance: 0, movements: [] });

  for (const invalid of [
    { type: "transfer" }, { amount: 0 }, { amount: -1 }, { amount: 0.004 },
    { amount: null }, { amount: "10" }, { amount: { toString: null } }, { amount: Number.MAX_VALUE },
    { date: "2025-02-29" }, { date: "2024-04-31" }, { date: "2024-2-29" },
    { date: "2024-13-01" }, { date: "2024-02-29T01:00:00Z" }, { note: 42 },
  ]) {
    const result = await move({ ...deposit, ...invalid });
    assert.equal(result.status, 400, JSON.stringify(result));
  }
  assert.equal((await read()).body.balance, 0);

  const saved = await move({ ...deposit, user_id: "legacy" });
  assert.equal(saved.status, 201);
  const added = saved.body.movement;
  assert.equal(added.user_id, id);
  assert.equal(added.amount, 100.08);
  assert.equal(added.note, "Emergências");
  assert.equal((await read()).body.balance, 100.08);

  const withdrawal = { type: "withdrawal", amount: 40.08, date: "2024-03-01" };
  const withdrawn = await move(withdrawal);
  assert.equal(withdrawn.status, 201);
  const withdrawalId = withdrawn.body.movement.id;
  assert.equal(withdrawn.body.movement.note, null);
  const afterWithdrawal = (await read()).body;
  assert.equal(afterWithdrawal.balance, 60);
  assert.deepEqual(afterWithdrawal.movements.map((movement) => movement.id), [withdrawalId, added.id]);

  const oversized = await move({ ...withdrawal, amount: 60.01 });
  assert.equal(oversized.status, 400);
  assert.match(oversized.body.error.message, /excede o saldo/);
  assert.equal((await remove(added.id)).status, 400);
  assert.equal((await remove("inexistente")).status, 404);
  assert.equal((await remove(added.id, other)).status, 404);
  assert.equal((await move(withdrawal, other)).status, 400);
  assert.deepEqual((await read(other)).body, initial.body);
  assert.deepEqual((await read()).body, afterWithdrawal);

  const concurrent = await Promise.all([move({ ...withdrawal, amount: 50 }), move({ ...withdrawal, amount: 50 })]);
  assert.deepEqual(concurrent.map((result) => result.status).sort(), [201, 400]);
  assert.equal((await read()).body.balance, 10);
  assert.equal((await remove(concurrent.find((result) => result.status === 201).body.movement.id)).status, 200);
  assert.equal((await remove(withdrawalId)).status, 200);
  assert.equal((await read()).body.balance, 100.08);
  assert.equal((await remove(added.id)).status, 200);
  assert.deepEqual((await read()).body, initial.body);
  assert.deepEqual(db.prepare("SELECT * FROM transactions").all(), [legacyTransaction]);
});
