import { Hono } from "hono";
import { db } from "../db.ts";

type TotalRow = { total: number };

const summary = new Hono();

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function nextMonthStart(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const nextYear = monthNumber === 12 ? year + 1 : year;
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
}

// GET summary from selected month
summary.get("/", (c) => {
  const month = c.req.query("month") ?? currentMonth();

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return c.json({ error: "month must be in YYYY-MM format" }, 400);
  }

  const start = `${month}-01`;
  const end = nextMonthStart(month);

  const income = db
    .query(
      `SELECT COALESCE(SUM(amount), 0) AS total
      FROM transactions
      WHERE type = 'income' AND date >= ? AND date < ?`,
    )
    .get(start, end) as TotalRow;

  const expense = db
    .query(
      `SELECT COALESCE(SUM(amount), 0) AS total
      FROM transactions
      WHERE type = 'expense' AND date >= ? AND date < ?`,
    )
    .get(start, end) as TotalRow;

  const balance = db
    .query(
      `SELECT
       (SELECT COALESCE(SUM(opening_balance), 0)
        FROM accounts WHERE archived = 0)
       + (SELECT COALESCE(SUM(amount), 0)
          FROM transactions WHERE type = 'income')
       - (SELECT COALESCE(SUM(amount), 0)
          FROM transactions WHERE type = 'expense')
     AS total`,
    )
    .get() as TotalRow;

  return c.json({
    month,
    balance: balance.total,
    income: income.total,
    expense: expense.total,
    net: income.total - expense.total,
  });
});

export default summary;
