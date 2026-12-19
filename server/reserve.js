import { randomUUID } from "node:crypto";
import { toCents } from "./money.js";

const maxBalance = BigInt(Number.MAX_SAFE_INTEGER);

function sumCents(rows) {
  return rows.reduce((sum, row) => sum + (row.type === "deposit" ? BigInt(row.amount) : -BigInt(row.amount)), 0n);
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function registerReserveRoutes(app, { db, requireUser, requireSession }) {
  // Persist and sum integer cents. The API exposes amounts in reais.
  const balance = db.prepare(`
    SELECT type, amount FROM reserve_movements WHERE user_id = ?
  `);
  const list = db.prepare(`
    SELECT id, user_id, type, amount, date, note, created_at
    FROM reserve_movements WHERE user_id = ? ORDER BY date DESC, created_at DESC, id DESC
  `);
  const insert = db.prepare(`
    INSERT INTO reserve_movements (id, user_id, type, amount, date, note, created_at)
    VALUES (@id, @user_id, @type, @amount, @date, @note, @created_at)
  `);
  const find = db.prepare("SELECT type, amount FROM reserve_movements WHERE id = ? AND user_id = ?").safeIntegers();
  const remove = db.prepare("DELETE FROM reserve_movements WHERE id = ? AND user_id = ?");

  const createMovement = db.transaction((movement) => {
    const current = sumCents(balance.all(movement.user_id));
    const amount = BigInt(movement.amount);
    if (movement.type === "withdrawal" && amount > current) {
      return { status: 400, message: "O valor do resgate excede o saldo da reserva." };
    }
    if (movement.type === "deposit" && current + amount > maxBalance) {
      return { status: 400, message: "O saldo da reserva excederia o valor máximo permitido." };
    }
    insert.run(movement);
    return { status: 201, movement: { ...movement, amount: movement.amount / 100 } };
  });

  const deleteMovement = db.transaction((id, userId) => {
    const movement = find.get(id, userId);
    if (!movement) return { status: 404, message: "Movimento da reserva não encontrado." };

    const current = sumCents(balance.all(userId));
    if (movement.type === "deposit" && movement.amount > current) {
      return { status: 400, message: "Exclua primeiro os resgates necessários para manter o saldo da reserva positivo ou zerado." };
    }
    if (movement.type === "withdrawal" && current + movement.amount > maxBalance) {
      return { status: 400, message: "O saldo da reserva excederia o valor máximo permitido." };
    }
    remove.run(id, userId);
    return { status: 200, deleted: id };
  });

  app.get("/api/reserve", requireUser, requireSession, (req, res) => {
    const rows = list.all(req.user.id);
    const cents = sumCents(rows);
    res.json({
      balance: Number(cents) / 100,
      movements: rows.map((row) => ({ ...row, amount: row.amount / 100 })),
    });
  });

  app.post("/api/reserve/movements", requireUser, requireSession, (req, res) => {
    const { type, amount, date, note } = req.body ?? {};
    if (type !== "deposit" && type !== "withdrawal") {
      return res.status(400).json({ error: { message: "Tipo de movimento inválido." } });
    }
    const cents = toCents(amount);
    if (!Number.isSafeInteger(cents) || cents <= 0) {
      return res.status(400).json({ error: { message: "Informe um valor válido de pelo menos R$ 0,01." } });
    }
    if (!validDate(date)) {
      return res.status(400).json({ error: { message: "Informe uma data válida no formato AAAA-MM-DD." } });
    }
    if (note != null && typeof note !== "string") {
      return res.status(400).json({ error: { message: "A observação deve ser um texto." } });
    }

    const result = createMovement.immediate({
      id: randomUUID(),
      user_id: req.user.id,
      type,
      amount: cents,
      date,
      note: note?.trim() || null,
      created_at: new Date().toISOString(),
    });
    if (result.message) return res.status(result.status).json({ error: { message: result.message } });
    res.status(result.status).json({ movement: result.movement });
  });

  app.delete("/api/reserve/movements/:id", requireUser, requireSession, (req, res) => {
    const result = deleteMovement.immediate(req.params.id, req.user.id);
    if (result.message) return res.status(result.status).json({ error: { message: result.message } });
    res.json({ deleted: result.deleted });
  });
}
