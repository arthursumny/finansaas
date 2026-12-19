import { toCents } from "./money.js";

const localDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });

export function normalizeSubscription(db, userId, changes, previous = {}) {
  const normalized = { ...changes };
  if (changes.amount !== undefined) {
    const cents = toCents(Number(changes.amount));
    if (!Number.isSafeInteger(cents) || changes.amount === null) throw new Error("Valor da assinatura inválido.");
    normalized.amount = cents / 100;
  }

  const cardId = changes.card_id !== undefined
    ? changes.card_id
    : changes.payment_method === "cash" ? null : previous.card_id;
  if (cardId != null) {
    const card = db.prepare("SELECT is_active FROM cards WHERE id = ? AND user_id = ?").get(cardId, userId);
    if (!card || (!card.is_active && cardId !== previous.card_id)) {
      throw new Error("Cartão inválido ou inativo para este usuário.");
    }
  }
  normalized.card_id = (changes.type ?? previous.type) === "income" ? null : cardId ?? null;
  normalized.payment_method = normalized.card_id ? "credit" : "cash";
  return normalized;
}

export function saveSubscriptionChanges(db, userId, matching, changes, quoteIdentifier) {
  const updateOccurrences = db.prepare(`
    UPDATE transactions
    SET type = @type, description = @description, amount = @amount, category = @category,
        card_id = @card_id, payment_method = @payment_method, updated_at = @updated_at
    WHERE user_id = @user_id AND subscription_id = @id AND status = 'pending' AND date >= @today
  `);
  const today = localDay.format(new Date());
  return matching.map((previous) => {
    const normalized = normalizeSubscription(db, userId, changes, previous);
    const keys = Object.keys(normalized);
    const assignments = keys.map((key) => `${quoteIdentifier(key)} = ?`).join(", ");
    db.prepare(`UPDATE subscriptions SET ${assignments} WHERE id = ? AND user_id = ?`)
      .run(...keys.map((key) => normalized[key]), previous.id, userId);

    const updated = { ...previous, ...normalized };
    updateOccurrences.run({ ...updated, today });
    return updated;
  });
}

export function registerSubscriptionRoutes(app, { db, requireUser, requireSession }) {
  const remove = db.prepare("DELETE FROM subscriptions WHERE id = ? AND user_id = ?");
  const removeOccurrences = db.prepare(`
    DELETE FROM transactions WHERE subscription_id = ? AND user_id = ? AND status = 'pending' AND date >= ?
  `);
  const cancel = db.transaction((id, userId, today) => {
    if (!remove.run(id, userId).changes) return null;
    return removeOccurrences.run(id, userId, today).changes;
  });

  app.post("/api/subscriptions/:id/cancel", requireUser, requireSession, (req, res) => {
    const removed = cancel.immediate(req.params.id, req.user.id, localDay.format(new Date()));
    if (removed === null) return res.status(404).json({ error: { message: "Assinatura não encontrada." } });
    res.json({ removed_occurrences: removed });
  });
}
