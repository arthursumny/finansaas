-- SQLite schema produced by server/index.js at commit 4093749.
CREATE TABLE users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      email_verified_at TEXT,
      pending_email TEXT
    );

CREATE TABLE sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

CREATE TABLE auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL
    );

CREATE TABLE profiles (
      id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      email TEXT,
      full_name TEXT,
      created_at TEXT,
      updated_at TEXT
    );

CREATE TABLE categories (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      created_at TEXT
    );

CREATE TABLE cards (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT 'outro',
      limit_amount REAL NOT NULL DEFAULT 0,
      closing_day INTEGER NOT NULL DEFAULT 1,
      due_day INTEGER NOT NULL DEFAULT 10,
      color TEXT DEFAULT '#6366f1',
      is_active INTEGER NOT NULL DEFAULT 1,
      min_payment_percent REAL NOT NULL DEFAULT 15,
      parent_card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
      created_at TEXT,
      updated_at TEXT
    );

CREATE INDEX idx_cards_user_id ON cards(user_id);

CREATE TABLE card_invoice_payments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
      reference_month TEXT NOT NULL,
      amount REAL NOT NULL,
      created_at TEXT NOT NULL
    );

CREATE TABLE transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('paid', 'pending')),
      is_recurring INTEGER DEFAULT 0,
      recurrence_type TEXT,
      recurrence_count INTEGER DEFAULT 1,
      recurrence_group_id TEXT,
      recurrence_start_date TEXT,
      recurrence_end_date TEXT,
      original_amount REAL,
      discount_amount REAL,
      is_subscription INTEGER DEFAULT 0,
      subscription_day INTEGER,
      subscription_id TEXT,
      card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
      payment_method TEXT,
      installment_group_id TEXT,
      installment_number INTEGER,
      installment_total INTEGER,
      created_at TEXT,
      updated_at TEXT
    );

CREATE TABLE tags (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#3b82f6',
      created_at TEXT,
      UNIQUE(user_id, name)
    );

CREATE TABLE transaction_tags (
      id TEXT PRIMARY KEY,
      transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
      tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      created_at TEXT,
      UNIQUE(transaction_id, tag_id)
    );

CREATE TABLE budgets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      amount REAL NOT NULL,
      period TEXT NOT NULL CHECK (period IN ('monthly', 'yearly')),
      created_at TEXT,
      updated_at TEXT,
      UNIQUE(user_id, category_id)
    );

CREATE TABLE goals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT,
      target_amount REAL NOT NULL,
      current_amount REAL DEFAULT 0,
      target_date TEXT,
      period TEXT NOT NULL CHECK (period IN ('monthly', 'yearly', 'custom')),
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT,
      updated_at TEXT,
      completed_at TEXT
    );

CREATE TABLE reserve_movements (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal')),
      amount INTEGER NOT NULL CHECK (amount > 0),
      date TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL
    );

CREATE INDEX idx_reserve_movements_user_date ON reserve_movements(user_id, date DESC);

CREATE TABLE subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('paid', 'pending')),
      charge_day INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      start_date TEXT NOT NULL,
      created_at TEXT,
      updated_at TEXT
    , card_id TEXT REFERENCES cards(id) ON DELETE SET NULL, payment_method TEXT DEFAULT 'cash');

CREATE TABLE subscription_tags (
      id TEXT PRIMARY KEY,
      subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
      tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      created_at TEXT,
      UNIQUE(subscription_id, tag_id)
    );

CREATE TABLE api_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      token_prefix TEXT NOT NULL,
      scopes TEXT NOT NULL DEFAULT '[]',
      last_used_at TEXT,
      revoked_at TEXT,
      created_at TEXT
    );

CREATE UNIQUE INDEX idx_transactions_subscription_date
      ON transactions(subscription_id, date)
      WHERE subscription_id IS NOT NULL;

CREATE INDEX idx_auth_tokens_hash ON auth_tokens(token_hash);

CREATE INDEX idx_auth_tokens_user_type ON auth_tokens(user_id, type);

CREATE INDEX idx_sessions_token_hash ON sessions(token_hash);

CREATE INDEX idx_sessions_user_id ON sessions(user_id);

CREATE INDEX idx_transactions_card_id ON transactions(card_id);

CREATE INDEX idx_transactions_installment_group ON transactions(installment_group_id);

CREATE INDEX idx_cards_parent_card_id ON cards(parent_card_id);

CREATE INDEX idx_cip_card_month ON card_invoice_payments(card_id, reference_month);

CREATE INDEX idx_cip_user_id ON card_invoice_payments(user_id);
