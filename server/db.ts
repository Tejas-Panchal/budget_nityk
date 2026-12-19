import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { migrate } from "./schema.ts";
import { seed } from "./seed.ts";

mkdirSync("data", { recursive: true });

export const db = new Database("data/budget.db", { create: true });

db.run("PRAGMA journal_mode = WAL;");
db.run("PRAGMA foreign_keys = ON;");

migrate(db);
seed(db);
