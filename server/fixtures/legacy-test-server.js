import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";

export async function startLegacyTestServer(context, seed, schema = "schema-dbc6d23.sql") {
  const dataDir = mkdtempSync(join(tmpdir(), "finansaas-legacy-"));
  const databasePath = join(dataDir, "test.sqlite");
  let server;
  let db;

  context.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    db?.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  const legacy = new Database(databasePath);
  try {
    legacy.pragma("foreign_keys = ON");
    legacy.exec(readFileSync(new URL(schema, import.meta.url), "utf8"));
    seed(legacy);
  } finally {
    legacy.close();
  }

  process.env.DATA_DIR = dataDir;
  process.env.DATABASE_PATH = databasePath;
  delete process.env.RESEND_API_KEY;
  delete process.env.EMAIL_FROM;
  const current = await import("../index.js");
  db = current.db;
  server = current.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, { method = "GET", token, apiKey, body } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (apiKey) headers["X-Finansaas-Api-Key"] = apiKey;
    const response = await fetch(baseUrl + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }

  async function signup(email) {
    const result = await request("/auth/signup", {
      method: "POST",
      body: { email, password: "Password123" },
    });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return { token: result.body.session.access_token, id: result.body.user.id };
  }

  const query = (token, table, action, options = {}) =>
    request("/query", { method: "POST", token, body: { table, action, ...options } });

  function createApiKey(userId) {
    const key = "fs_test_session_requirement";
    db.prepare("INSERT INTO api_tokens (id, user_id, name, token_hash, token_prefix) VALUES (?, ?, ?, ?, ?)")
      .run("test-key", userId, "Chave de teste", createHash("sha256").update(key).digest("hex"), "fs_test");
    return key;
  }

  return { db, request, signup, query, createApiKey };
}
