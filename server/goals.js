import { randomUUID } from "node:crypto";
import { toCents } from "./money.js";

const maxBalance = BigInt(Number.MAX_SAFE_INTEGER);

function validDate(value) {
  if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function goalStatus(goal, now) {
  if (goal.status === "paused" || goal.status === "cancelled") {
    return { status: goal.status, completed_at: goal.completed_at };
  }
  const completed = goal.current_amount >= goal.target_amount;
  return { status: completed ? "completed" : "active", completed_at: completed ? (goal.completed_at || now) : null };
}

function saveBalance(db, goal, cents, now, updatedAt = now) {
  const currentAmount = Number(cents) / 100;
  const { status, completed_at } = goalStatus({ ...goal, current_amount: currentAmount }, now);
  db.prepare("UPDATE goals SET current_amount = ?, status = ?, completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?")
    .run(currentAmount, status, completed_at, updatedAt, goal.id, goal.user_id);
}

export function migrateGoalMovements(db) {
  db.transaction(() => {
    if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'goal_movements'").get()) return;
    db.exec(`
      CREATE TABLE IF NOT EXISTS goal_movements (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
        type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal')),
        amount INTEGER NOT NULL CHECK (typeof(amount) = 'integer' AND amount > 0),
        date TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_goal_movements_goal ON goal_movements(goal_id);
      CREATE INDEX IF NOT EXISTS idx_goal_movements_user_date ON goal_movements(user_id, date DESC, created_at DESC);
    `);

    // The old schema stored a manual total, with no history to reconstruct.
    const now = new Date().toISOString();
    const insert = db.prepare(`
      INSERT INTO goal_movements (id, user_id, goal_id, type, amount, date, note, created_at)
      VALUES (?, ?, ?, 'deposit', ?, ?, 'Saldo anterior à migração', ?)
    `);
    for (const goal of db.prepare("SELECT * FROM goals").all()) {
      const cents = toCents(Number(goal.current_amount || 0));
      if (!Number.isSafeInteger(cents)) throw new Error(`Saldo legado inválido para a meta ${goal.id}.`);
      if (cents > 0) {
        const date = [goal.updated_at, goal.created_at, now]
          .map((timestamp) => timestamp?.slice(0, 10)).find(validDate);
        insert.run(randomUUID(), goal.user_id, goal.id, cents, date, now);
      }
      saveBalance(db, goal, Math.max(0, cents), now, goal.updated_at);
    }
  }).immediate();
}

function inReais(movement) {
  return { ...movement, amount: Number(movement.amount) / 100 };
}

export function registerGoalRoutes(app, { db, requireUser, requireSession }) {
  const listGoals = db.prepare("SELECT * FROM goals WHERE user_id = ? ORDER BY created_at DESC, id DESC");
  const listMovements = db.prepare(`
    SELECT * FROM goal_movements WHERE user_id = ? ORDER BY date DESC, created_at DESC, id DESC
  `);
  const getGoal = db.prepare("SELECT * FROM goals WHERE id = ? AND user_id = ?");
  const getMovement = db.prepare("SELECT * FROM goal_movements WHERE id = ? AND user_id = ? AND goal_id = ?").safeIntegers();
  const getAmounts = db.prepare("SELECT type, amount FROM goal_movements WHERE goal_id = ? AND user_id = ?").safeIntegers();
  const insert = db.prepare(`
    INSERT INTO goal_movements (id, user_id, goal_id, type, amount, date, note, created_at)
    VALUES (@id, @user_id, @goal_id, @type, @amount, @date, @note, @created_at)
  `);
  const remove = db.prepare("DELETE FROM goal_movements WHERE id = ? AND user_id = ? AND goal_id = ?");

  const read = db.transaction((userId) => ({
    goals: listGoals.all(userId),
    movements: listMovements.all(userId).map(inReais),
  }));
  const currentBalance = (goal) => getAmounts.all(goal.id, goal.user_id)
    .reduce((sum, row) => sum + (row.type === "deposit" ? row.amount : -row.amount), 0n);

  const create = db.transaction((movement) => {
    const goal = getGoal.get(movement.goal_id, movement.user_id);
    if (!goal) return [404, "Meta não encontrada."];
    const change = BigInt(movement.amount) * (movement.type === "deposit" ? 1n : -1n);
    const balance = currentBalance(goal) + change;
    if (balance < 0n) return [400, "O valor do resgate excede o saldo da meta."];
    if (balance > maxBalance) return [400, "O saldo da meta excederia o valor máximo permitido."];
    insert.run(movement);
    saveBalance(db, goal, balance, movement.created_at);
    return [201, { movement: inReais(movement) }];
  });

  const deleteMovement = db.transaction((id, goalId, userId) => {
    const goal = getGoal.get(goalId, userId);
    const movement = getMovement.get(id, userId, goalId);
    if (!goal || !movement) return [404, "Movimento da meta não encontrado."];
    const balance = currentBalance(goal) + (movement.type === "deposit" ? -movement.amount : movement.amount);
    if (balance < 0n) return [400, "Exclua primeiro os resgates necessários para manter o saldo da meta positivo ou zerado."];
    if (balance > maxBalance) return [400, "O saldo da meta excederia o valor máximo permitido."];
    remove.run(id, userId, goalId);
    saveBalance(db, goal, balance, new Date().toISOString());
    return [200, { deleted: id }];
  });

  const send = (res, [status, body]) => res.status(status)
    .json(typeof body === "string" ? { error: { message: body } } : body);

  app.get("/api/goals", requireUser, requireSession, (req, res) => res.json(read(req.user.id)));

  app.post("/api/goals/:goalId/movements", requireUser, requireSession, (req, res) => {
    const { type, amount, date, note } = req.body ?? {};
    if (type !== "deposit" && type !== "withdrawal") return send(res, [400, "Tipo de movimento inválido."]);
    const cents = toCents(amount);
    if (!Number.isSafeInteger(cents) || cents <= 0) return send(res, [400, "Informe um valor válido de pelo menos R$ 0,01."]);
    if (!validDate(date)) return send(res, [400, "Informe uma data válida no formato AAAA-MM-DD."]);
    if (note != null && typeof note !== "string") return send(res, [400, "A observação deve ser um texto."]);

    return send(res, create.immediate({
      id: randomUUID(),
      user_id: req.user.id,
      goal_id: req.params.goalId,
      type,
      amount: cents,
      date,
      note: note?.trim() || null,
      created_at: new Date().toISOString(),
    }));
  });

  app.delete("/api/goals/:goalId/movements/:id", requireUser, requireSession, (req, res) =>
    send(res, deleteMovement.immediate(req.params.id, req.params.goalId, req.user.id)));
}
