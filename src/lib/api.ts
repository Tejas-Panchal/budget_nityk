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

export type TransactionType = "income" | "expense" | "transfer";

export type Transaction = {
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

export type TransactionInput = {
  type: TransactionType;
  amount: number;
  accountId: string;
  categoryId?: string | null;
  tagId?: string | null;
  toAccountId?: string | null;
  date: string;
  note?: string;
};

export type AppSettings = Record<string, string>;

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init);

  if (!res.ok) {
    let message = `Request failed: ${res.status} ${res.statusText}`;

    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Response wasn't JSON; keep the default message.
    }

    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return res.json() as Promise<T>;
}

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const getAccounts = () => apiRequest<Account[]>("/api/accounts");
export const getCategories = () => apiRequest<Category[]>("/api/categories");
export const getSummary = (month: string) =>
  apiRequest<Summary>(`/api/summary?month=${encodeURIComponent(month)}`);
export const getSettings = () => apiRequest<AppSettings>("/api/settings");

// Transactions api endpoints
export const getTransactions = (month: string) =>
  apiRequest<Transaction[]>(
    `/api/transactions?month=${encodeURIComponent(month)}`,
  );
export const createTransaction = (input: TransactionInput) =>
  apiRequest<Transaction>("/api/transactions", jsonInit("POST", input));
export const updateTransaction = (id: string, input: TransactionInput) =>
  apiRequest<Transaction>(
    `/api/transactions/${encodeURIComponent(id)}`,
    jsonInit("PUT", input),
  );
export const deleteTransaction = (id: string) =>
  apiRequest<Transaction>(`/api/transactions/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
