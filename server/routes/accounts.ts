import { Hono } from "hono";
import { db } from "../db.ts";

type AccountRow = {
  id: string;
  name: string;
  type: "cash" | "bank" | "savings" | "credit";
  openingBalance: number;
  balance: number;
  color: string;
  sortOrder: number;
  createdAt: string;
};

const SELECT_ACCOUNT = `
  SELECT
    a.id,
    a.name,
    a.type,
    a.opening_balance AS openingBalance,
    a.color,
    a.sort_order AS sortOrder,
    a.created_at AS createdAt,
    a.opening_balance
      + COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.account_id = a.id AND t.type = 'income'
        ), 0)
      - COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.account_id = a.id AND t.type = 'expense'
        ), 0)
      - COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.account_id = a.id AND t.type = 'transfer'
        ), 0)
      + COALESCE((
          SELECT SUM(t.amount) FROM transactions t
          WHERE t.to_account_id = a.id AND t.type = 'transfer'
        ), 0)
      AS balance
  FROM accounts a
`;

const accounts = new Hono();

// GET all accounts
accounts.get("/", (c) => {
  const rows = db
    .query(
      `${SELECT_ACCOUNT}
    WHERE archived = 0
    ORDER BY sort_order, name`,
    )
    .all() as AccountRow[];

  return c.json(rows);
});

// GET single account details
accounts.get("/:id", (c) => {
  const id = c.req.param("id");

  const row = db
    .query(`${SELECT_ACCOUNT} WHERE id = ?`)
    .get(id) as AccountRow | null;

  if (!row) {
    return c.json({ error: "Account not found" }, 404);
  }

  return c.json(row);
});

export default accounts;
