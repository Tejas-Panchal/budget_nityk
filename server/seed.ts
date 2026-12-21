import type { Database } from "bun:sqlite";

type SeedCategory = {
  id: string;
  name: string;
  kind: "income" | "expense";
  color: string;
};

const categories: SeedCategory[] = [
  { id: "cat-food", name: "Food & Drink", kind: "expense", color: "#f87171" },
  { id: "cat-groceries", name: "Groceries", kind: "expense", color: "#fb923c" },
  { id: "cat-transport", name: "Transport", kind: "expense", color: "#fbbf24" },
  { id: "cat-housing", name: "Housing", kind: "expense", color: "#a3e635" },
  { id: "cat-utilities", name: "Utilities", kind: "expense", color: "#34d399" },
  { id: "cat-shopping", name: "Shopping", kind: "expense", color: "#22d3ee" },
  { id: "cat-health", name: "Health", kind: "expense", color: "#60a5fa" },
  {
    id: "cat-entertainment",
    name: "Entertainment",
    kind: "expense",
    color: "#a78bfa",
  },
  { id: "cat-education", name: "Education", kind: "expense", color: "#f472b6" },
  { id: "cat-other-expense", name: "Other", kind: "expense", color: "#9ca3af" },
  { id: "cat-salary", name: "Salary", kind: "income", color: "#4ade80" },
  { id: "cat-freelance", name: "Freelance", kind: "income", color: "#2dd4bf" },
  { id: "cat-gifts", name: "Gifts", kind: "income", color: "#facc15" },
  {
    id: "cat-other-income",
    name: "Other",
    kind: "income",
    color: "#9ca3af",
  },
];

export function seed(db: Database) {
  const row = db.query("SELECT COUNT(*) AS count FROM categories").get() as {
    count: number;
  };
  if (row.count > 0) return;

  const insertCategory = db.query(
    "INSERT INTO categories (id, name, kind, color, sort_order) VALUES (?, ?, ?, ?, ?)",
  );
  const insertAccount = db.query(
    "INSERT INTO accounts (id, name, type, color) VALUES (?, ?, ?, ?)",
  );
  const insertSetting = db.query(
    "INSERT INTO settings (key, value) VALUES (?, ?)",
  );

  const run = db.transaction(() => {
    categories.forEach((category, index) => {
      insertCategory.run(
        category.id,
        category.name,
        category.kind,
        category.color,
        index,
      );
    });

    insertAccount.run("acc-cash", "Cash", "cash", "#c084fc");
    insertAccount.run("acc-bank", "Bank", "bank", "#c4827d");

    insertSetting.run("currency", "INR");
    insertSetting.run("locale", "en-IN");
    insertSetting.run("theme", "system");
  });

  run();
}
