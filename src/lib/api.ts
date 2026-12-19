export type Account = {
  id: string;
  name: string;
  type: "cash" | "bank" | "savings" | "credit";
  openingBalance: number;
  color: string;
  sortOrder: number;
  createdAt: string;
};

export type Category = {
  id: string;
  name: string;
  kind: "income" | "expense";
  color: string;
  sortOrder: number;
  createdAt: string;
};

export type Summary = {
  month: string;
  balance: number;
  income: number;
  expense: number;
  net: number;
};

export type AppSettings = Record<string, string>;

async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(path);

  if (!res.ok) {
    throw new Error(`Request failed: ${res.status} ${res.statusText}`);
  }

  return res.json() as Promise<T>;
}

export const getAccounts = () => apiGet<Account[]>("/api/accounts");
export const getCategories = () => apiGet<Category[]>("/api/categories");
export const getSummary = (month: string) =>
  apiGet<Summary>(`/api/summary?month=${encodeURIComponent(month)}`);
export const getSettings = () => apiGet<AppSettings>("/api/settings");
