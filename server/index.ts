import { Hono } from "hono";
import { db } from "./db";
import accounts from "./routes/accounts";
import categories from "./routes/categories";
import summary from "./routes/summary";
import transactions from "./routes/transactions";

const app = new Hono();

app.get("/api/health", (c) => {
  const row = db.query("SELECT 1 AS ok").get() as { ok: number } | null;
  return c.json({ ok: row?.ok === 1 });
});

app.get("/api/ping", (c) => c.json({ pong: true }));

app.route("/api/accounts", accounts);
app.route("/api/categories", categories);
app.route("/api/summary", summary);
app.route("/api/transactions", transactions);

app.get("/api/settings", (c) => {
  const rows = db.query("SELECT key, value FROM settings").all() as {
    key: string;
    value: string;
  }[];

  const settings: Record<string, string> = Object.fromEntries(
    rows.map((row) => [row.key, row.value]),
  );

  return c.json(settings);
});

app.notFound((c) => c.json({ error: "Not Found" }, 404));

export default {
  port: Number(process.env.PORT ?? 3001),
  fetch: app.fetch,
};
