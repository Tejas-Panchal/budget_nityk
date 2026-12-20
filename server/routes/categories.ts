import { Hono } from "hono";
import { db } from "../db.ts";

type CategoryRow = {
  id: string;
  name: string;
  kind: "income" | "expense";
  color: string;
  sortOrder: number;
  createdAt: string;
};

const categories = new Hono();

// GET all categories
categories.get("/", (c) => {
  const rows = db
    .query(
      `SELECT id, name, kind, color,
              sort_order AS sortOrder, created_at AS createdAt
       FROM categories
       WHERE archived = 0
       ORDER BY kind, sort_order, name`,
    )
    .all() as CategoryRow[];

  return c.json(rows);
});

export default categories;
