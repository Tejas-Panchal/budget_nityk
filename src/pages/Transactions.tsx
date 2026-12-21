import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  getAccounts,
  getCategories,
  getSettings,
  type Account,
  type Category,
  type Transaction,
  type TransactionInput,
  type TransactionType,
} from "../lib/api";
import {
  useCreateTransaction,
  useDeleteTransaction,
  useTransactions,
  useUpdateTransaction,
} from "../hooks/useTransactions";
import { formatDateLabel } from "../lib/dates";
import { formatMoney } from "../lib/format";

type TransactionsProps = {
  month: string;
};

function today() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function defaultDate(month: string) {
  const now = new Date();
  const current = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return month === current ? today() : `${month}-01`;
}

function groupByDate(transactions: Transaction[]) {
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    const existing = groups.get(tx.date);

    if (existing) existing.push(tx);
    else groups.set(tx.date, [tx]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => ({ date, transactions: items }));
}

type TransactionDialogProps = {
  month: string;
  accounts: Account[];
  categories: Category[];
  transaction?: Transaction;
  initial?: Transaction;
  onClose: () => void;
  onDuplicate?: (transaction: Transaction) => void;
  onSubmit: (input: TransactionInput) => Promise<unknown>;
};

function TransactionDialog({
  month,
  accounts,
  categories,
  transaction,
  initial,
  onClose,
  onDuplicate,
  onSubmit,
}: TransactionDialogProps) {
  const source = transaction ?? initial;

  const [type, setType] = useState<TransactionType>(
    source?.type ?? "expense",
  );
  const [amount, setAmount] = useState(source ? String(source.amount) : "");
  const [accountId, setAccountId] = useState(source?.accountId ?? "");
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? "");
  const [toAccountId, setToAccountId] = useState(source?.toAccountId ?? "");
  const [date, setDate] = useState(
    transaction?.date ?? (initial ? today() : defaultDate(month)),
  );
  const [note, setNote] = useState(source?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Derived defaults: no effects needed when lists load or type changes.
  const selectedAccountId = accounts.some((a) => a.id === accountId)
    ? accountId
    : (accounts[0]?.id ?? "");

  const filteredCategories = categories.filter((c) => c.kind === type);
  const selectedCategoryId = filteredCategories.some(
    (c) => c.id === categoryId,
  )
    ? categoryId
    : (filteredCategories[0]?.id ?? "");

  const otherAccounts = accounts.filter((a) => a.id !== selectedAccountId);
  const selectedToAccountId = otherAccounts.some((a) => a.id === toAccountId)
    ? toAccountId
    : (otherAccounts[0]?.id ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const submitter = (event.nativeEvent as SubmitEvent).submitter as
      | HTMLButtonElement
      | null;
    const keepOpen = submitter?.value === "continue";

    const amountValue = Number(amount);
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      setError("Enter an amount greater than 0");
      return;
    }

    if (!selectedAccountId) {
      setError("Create an account first");
      return;
    }

    if (type === "transfer" && !selectedToAccountId) {
      setError("Choose a destination account");
      return;
    }

    if (type !== "transfer" && !selectedCategoryId) {
      setError("Choose a category");
      return;
    }

    const input: TransactionInput = {
      type,
      amount: amountValue,
      accountId: selectedAccountId,
      categoryId: type === "transfer" ? null : selectedCategoryId,
      toAccountId: type === "transfer" ? selectedToAccountId : null,
      date,
      note: note.trim(),
    };

    setSaving(true);

    try {
      await onSubmit(input);

      if (keepOpen) {
        setAmount("");
        setNote("");
        setSaving(false);
      } else {
        onClose();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save transaction",
      );
      setSaving(false);
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={transaction ? "Edit transaction" : "Add transaction"}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-header">
          <h2>{transaction ? "Edit transaction" : "Add transaction"}</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <form className="tx-form" onSubmit={handleSubmit}>
          <select
            aria-label="Type"
            value={type}
            onChange={(event) =>
              setType(event.target.value as TransactionType)
            }
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </select>

          <input
            type="number"
            step="0.01"
            min="0"
            placeholder="Amount"
            aria-label="Amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            autoFocus
            required
          />

          <select
            aria-label="Account"
            value={selectedAccountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>

          {type === "transfer" ? (
            <select
              aria-label="Destination account"
              value={selectedToAccountId}
              onChange={(event) => setToAccountId(event.target.value)}
            >
              {otherAccounts.length === 0 && (
                <option value="">No other account</option>
              )}
              {otherAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Category"
              value={selectedCategoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {filteredCategories.length === 0 && (
                <option value="">No category</option>
              )}
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            aria-label="Date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            required
          />

          <input
            type="text"
            className="full"
            placeholder="Note (optional)"
            aria-label="Note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />

          {error && (
            <p className="tx-error" role="alert">
              {error}
            </p>
          )}

          <div className="tx-form-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            {!transaction && (
              <button
                type="submit"
                name="intent"
                value="continue"
                disabled={saving}
              >
                Continue
              </button>
            )}
            {transaction && (
              <button
                type="button"
                onClick={() => onDuplicate?.(transaction)}
              >
                Duplicate
              </button>
            )}
            <button type="submit" name="intent" value="add" disabled={saving}>
              {saving ? "Saving…" : transaction ? "Save" : "Add"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Transactions({ month }: TransactionsProps) {
  const accountsQuery = useQuery({
    queryKey: ["accounts"],
    queryFn: getAccounts,
  });
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
  });
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const transactionsQuery = useTransactions(month);

  const createTx = useCreateTransaction();
  const updateTx = useUpdateTransaction();
  const deleteTx = useDeleteTransaction();

  const currency = settings.data?.currency ?? "INR";
  const locale = settings.data?.locale ?? "en-IN";

  const [adding, setAdding] = useState(false);
  const [duplicateOf, setDuplicateOf] = useState<Transaction | null>(null);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accounts = accountsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const groups = groupByDate(transactionsQuery.data ?? []);

  async function handleDelete(id: string) {
    setError(null);

    try {
      await deleteTx.mutateAsync(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete transaction",
      );
    }
  }

  return (
    <section className="page">
      {error && (
        <p className="tx-error" role="alert">
          {error}
        </p>
      )}

      {transactionsQuery.isPending && <p>Loading…</p>}
      {transactionsQuery.isError && (
        <p className="tx-error">{transactionsQuery.error.message}</p>
      )}
      {transactionsQuery.data?.length === 0 && (
        <p className="tx-empty">No transactions this month.</p>
      )}

      {groups.length > 0 && (
        <div className="tx-groups">
            {groups.map((group) => (
              <section key={group.date} className="tx-day-section">
                <h3 className="tx-day">
                  {formatDateLabel(group.date, locale)}
                </h3>

                <div className="tx-day-list">
                  {group.transactions.map((tx) => (
                    <div key={tx.id} className="tx-row">
                      <span>
                        {tx.accountName}
                        {tx.type === "transfer"
                          ? ` → ${tx.toAccountName}`
                          : ""}
                      </span>
                      <span>
                        {tx.categoryName ??
                          (tx.type === "transfer" ? "Transfer" : "—")}
                      </span>
                      <span className="tx-note">{tx.note || "—"}</span>
                      <span
                        className={`tx-amount ${
                          tx.type === "income"
                            ? "text-income"
                            : tx.type === "expense"
                              ? "text-expense"
                              : ""
                        }`}
                      >
                        {tx.type === "income"
                          ? "+"
                          : tx.type === "expense"
                            ? "−"
                            : ""}
                        {formatMoney(tx.amount, currency, locale)}
                      </span>
                      <span className="tx-actions">
                        <button type="button" onClick={() => setEditing(tx)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() => handleDelete(tx.id)}
                          disabled={deleteTx.isPending}
                        >
                          Delete
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

      <button
        type="button"
        className="fab"
        aria-label="Add transaction"
        onClick={() => {
          setDuplicateOf(null);
          setAdding(true);
        }}
      >
        +
      </button>

      {adding && (
        <TransactionDialog
          month={month}
          initial={duplicateOf ?? undefined}
          accounts={accounts}
          categories={categories}
          onClose={() => {
            setAdding(false);
            setDuplicateOf(null);
          }}
          onSubmit={(input) => createTx.mutateAsync(input)}
        />
      )}

      {editing && (
        <TransactionDialog
          month={month}
          transaction={editing}
          accounts={accounts}
          categories={categories}
          onClose={() => setEditing(null)}
          onDuplicate={(tx) => {
            setEditing(null);
            setDuplicateOf(tx);
            setAdding(true);
          }}
          onSubmit={(input) => updateTx.mutateAsync({ id: editing.id, input })}
        />
      )}
    </section>
  );
}
