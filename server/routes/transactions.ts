import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { db } from "../db.ts";

type TransactionType = "income" | "expense" | "transfer";

type ParsedInput = {
  type: TransactionType;
  amount: number;
  accountId: string;
  categoryId: string | null;
  tagId: string | null;
  toAccountId: string | null;
  date: string;
  note: string;
};

type ValidationResult =
  { ok: true; value: ParsedInput } | { ok: false; error: string };

type OptionalIdResult =
  { ok: true; value: string | null } | { ok: false; error: string };

type TransactionRow = {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  note: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  tagId: string | null;
  tagName: string | null;
  toAccountId: string | null;
  toAccountName: string | null;
  createdAt: string;
};

const SELECT_ROW = `
  SELECT
    t.id,
    t.type,
    t.amount,
    t.date,
    t.note,
    t.account_id AS accountId,
    a.name AS accountName,
    t.category_id AS categoryId,
    c.name AS categoryName,
    c.color AS categoryColor,
    t.tag_id AS tagId,
    tg.name AS tagName,
    t.to_account_id AS toAccountId,
    ta.name AS toAccountName,
    t.created_at AS createdAt
  FROM transactions t
  JOIN accounts a ON a.id = t.account_id
  LEFT JOIN accounts ta ON ta.id = t.to_account_id
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN tags tg ON tg.id = t.tag_id
`;

function getTransaction(id: string) {
  return db
    .query(`${SELECT_ROW} WHERE t.id = ?`)
    .get(id) as TransactionRow | null;
}

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function nextMonthStart(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

function readOptionalId(value: unknown, field: string): OptionalIdResult {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: null };
  }

  if (typeof value !== "string") {
    return { ok: false, error: `${field} must be a string or null` };
  }

  return { ok: true, value };
}

function parseInput(body: unknown): ValidationResult {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }

  const raw = body as Record<string, unknown>;

  const type = raw.type;
  if (type !== "income" && type !== "expense" && type !== "transfer") {
    return { ok: false, error: "type must be income, expense, or transfer" };
  }

  const amount = raw.amount;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return {
      ok: false,
      error: "amount must be a positive number",
    };
  }

  const date = raw.date;
  if (typeof date !== "string" || !isValidDate(date)) {
    return {
      ok: false,
      error: "date must be a real date in YYYY-MM-DD format",
    };
  }

  const accountId = raw.accountId;
  if (typeof accountId !== "string" || accountId.length === 0) {
    return { ok: false, error: "accountId is required" };
  }

  let note = "";
  if (raw.note !== undefined && raw.note !== null) {
    if (typeof raw.note !== "string") {
      return { ok: false, error: "note must be a string" };
    }
    note = raw.note.trim();
  }

  const categoryId = readOptionalId(raw.categoryId, "categoryId");
  if (!categoryId.ok) return categoryId;

  const tagId = readOptionalId(raw.tagId, "tagId");
  if (!tagId.ok) return tagId;

  const toAccountId = readOptionalId(raw.toAccountId, "toAccountId");
  if (!toAccountId.ok) return toAccountId;

  if (type === "transfer") {
    if (!toAccountId.value) {
      return { ok: false, error: "toAccountId is required for transfers" };
    }
    if (toAccountId.value === accountId) {
      return { ok: false, error: "toAccountId must differ from accountId" };
    }
    if (categoryId.value) {
      return { ok: false, error: "categoryId must be null for transfers" };
    }
  } else {
    if (!categoryId.value) {
      return {
        ok: false,
        error: `categoryId is required for ${type} transactions`,
      };
    }
    if (toAccountId.value) {
      return {
        ok: false,
        error: `toAccountId must be null for ${type} transactions`,
      };
    }
  }

  const accountExists = db
    .query("SELECT id FROM accounts WHERE id = ? AND archived = 0")
    .get(accountId);
  if (!accountExists) {
    return { ok: false, error: "Account not found" };
  }

  if (toAccountId.value) {
    const targetExists = db
      .query("SELECT id FROM accounts WHERE id = ? AND archived = 0")
      .get(toAccountId.value);
    if (!targetExists) {
      return { ok: false, error: "Destination account not found" };
    }
  }

  if (categoryId.value) {
    const category = db
      .query("SELECT kind FROM categories WHERE id = ? AND archived = 0")
      .get(categoryId.value) as { kind: string } | null;

    if (!category) {
      return { ok: false, error: "Category not found" };
    }
    if (category.kind !== type) {
      return { ok: false, error: `Category kind must be ${type}` };
    }
  }

  if (tagId.value) {
    const tagExists = db
      .query("SELECT id FROM tags WHERE id = ? AND archived = 0")
      .get(tagId.value);
    if (!tagExists) {
      return { ok: false, error: "Tag not found" };
    }
  }

  return {
    ok: true,
    value: {
      type,
      amount,
      accountId,
      categoryId: categoryId.value,
      tagId: tagId.value,
      toAccountId: toAccountId.value,
      date,
      note,
    },
  };
}

const transactions = new Hono();

// GET transactions from selected month
transactions.get("/", (c) => {
  const month = c.req.query("month");
  const accountId = c.req.query("accountId");
  const categoryId = c.req.query("categoryId");

  const conditions: string[] = [];
  const params: string[] = [];

  if (month !== undefined) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return c.json({ error: "month must be in YYYY-MM format" }, 400);
    }
    conditions.push("t.date >= ? AND t.date < ?");
    params.push(`${month}-01`, nextMonthStart(month));
  }

  if (accountId) {
    conditions.push("(t.account_id = ? OR t.to_account_id = ?)");
    params.push(accountId, accountId);
  }

  if (categoryId) {
    conditions.push("t.category_id = ?");
    params.push(categoryId);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const rows = db
    .query(
      `${SELECT_ROW} ${where}
       ORDER BY t.date DESC, t.created_at DESC, t.id DESC`,
    )
    .all(...params) as TransactionRow[];

  return c.json(rows);
});

// GET single transaction using id
transactions.get("/:id", (c) => {
  const row = getTransaction(c.req.param("id"));

  if (!row) {
    return c.json({ error: "Transaction not found" }, 404);
  }

  return c.json(row);
});

// POST new transaction
transactions.post("/", async (c) => {
  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const result = parseInput(body);
  if (!result.ok) {
    return c.json({ error: result.error }, 400);
  }

  const input = result.value;
  const id = randomUUID();

  db.run(
    `INSERT INTO transactions
       (id, account_id, category_id, tag_id, to_account_id, type, amount, date, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.accountId,
      input.categoryId,
      input.tagId,
      input.toAccountId,
      input.type,
      input.amount,
      input.date,
      input.note,
    ],
  );

  return c.json(getTransaction(id), 201);
});

// PUT single transaction using id
transactions.put("/:id", async (c) => {
  const id = c.req.param("id");

  if (!getTransaction(id)) {
    return c.json({ error: "Transaction not found" }, 404);
  }

  let body: unknown;

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const result = parseInput(body);
  if (!result.ok) {
    return c.json({ error: result.error }, 400);
  }

  const input = result.value;

  db.run(
    `UPDATE transactions
     SET account_id = ?, category_id = ?, tag_id = ?, to_account_id = ?,
         type = ?, amount = ?, date = ?, note = ?
     WHERE id = ?`,
    [
      input.accountId,
      input.categoryId,
      input.tagId,
      input.toAccountId,
      input.type,
      input.amount,
      input.date,
      input.note,
      id,
    ],
  );

  return c.json(getTransaction(id));
});

// DELETE single transaction using id
transactions.delete("/:id", (c) => {
  const id = c.req.param("id");
  const existing = getTransaction(id);

  if (!existing) {
    return c.json({ error: "Transaction not found" }, 404);
  }

  db.run("DELETE FROM transactions WHERE id = ?", [id]);

  return c.json(existing);
});

export default transactions;
