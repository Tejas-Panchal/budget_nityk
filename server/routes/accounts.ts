import { Hono } from "hono";
import { db } from "../db.ts";

type AccountRow = {
  id: string;
  name: string;
  type: "cash" | "bank" | "savings" | "credit";
  openingBalance: number;
  color: string;
  sortOrder: number;
  createdAt: string;
};

const accounts = new Hono();

// GET all accounts
accounts.get("/", (c) => {
  const rows = db
    .query(
      `SELECT id, name, type, opening_balance AS openingBalance, color, sort_order AS sortOrder, created_at AS createdAt
    FROM accounts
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
    .query(
      `SELECT id, name, type, opening_balance AS openingBalance, color, sort_order AS sortOrder, created_at AS createdAt
    FROM accounts
    WHERE id = ?`,
    )
    .get(id) as AccountRow | null;

  if (!row) {
    return c.json({ error: "Account not found" }, 404);
  }

  return c.json(row);
});

export default accounts;
