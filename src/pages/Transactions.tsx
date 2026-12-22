import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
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
import DatePicker from "../components/DatePicker";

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
    .map(([date, items]) => {
      const categoryGroups = new Map<string, Transaction[]>();

      for (const tx of items) {
        const key =
          tx.type === "transfer"
            ? `transfer:${tx.id}`
            : `${tx.type}:${tx.categoryId ?? tx.categoryName ?? "none"}`;
        const existing = categoryGroups.get(key);

        if (existing) existing.push(tx);
        else categoryGroups.set(key, [tx]);
      }

      return { date, groups: [...categoryGroups.values()] };
    });
}

function clampOffset(value: number, min: number, max: number) {
  if (min > max) return (min + max) / 2;
  return Math.min(Math.max(value, min), max);
}

function getDialogBounds(
  element: HTMLElement,
  offset: { x: number; y: number },
) {
  const rect = element.getBoundingClientRect();
  const baseLeft = rect.left - offset.x;
  const baseTop = rect.top - offset.y;
  const margin = 8;

  return {
    minX: margin - baseLeft,
    maxX: window.innerWidth - margin - rect.width - baseLeft,
    minY: margin - baseTop,
    maxY: window.innerHeight - margin - rect.height - baseTop,
  };
}

type AnchorRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

function toAnchorRect(element: HTMLElement): AnchorRect {
  const rect = element.getBoundingClientRect();

  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

type AmountRow = {
  key: string;
  id?: string;
  amount: string;
  accountId: string;
  note: string;
};

let rowKeySeed = 0;

function newRow(overrides?: Partial<Omit<AmountRow, "key">>): AmountRow {
  rowKeySeed += 1;
  return {
    key: `row-${rowKeySeed}`,
    amount: "",
    accountId: "",
    note: "",
    ...overrides,
  };
}

type TransactionDialogProps = {
  month: string;
  locale: string;
  anchor?: AnchorRect | null;
  accounts: Account[];
  categories: Category[];
  transactions?: Transaction[];
  initial?: Transaction[];
  onClose: () => void;
  onDuplicate?: (transactions: Transaction[]) => void;
  onCreate: (input: TransactionInput) => Promise<unknown>;
  onUpdate?: (id: string, input: TransactionInput) => Promise<unknown>;
  onDelete?: (id: string) => Promise<unknown>;
};

function TransactionDialog({
  month,
  locale,
  anchor,
  accounts,
  categories,
  transactions,
  initial,
  onClose,
  onDuplicate,
  onCreate,
  onUpdate,
  onDelete,
}: TransactionDialogProps) {
  const isEditing = transactions !== undefined;
  const sourceList = transactions ?? initial;
  const source = sourceList?.[0];

  const [type, setType] = useState<TransactionType>(
    source?.type ?? "expense",
  );
  const [rows, setRows] = useState<AmountRow[]>(() => {
    if (sourceList && sourceList.length > 0 && source?.type !== "transfer") {
      return sourceList.map((tx) =>
        newRow({
          id: isEditing ? tx.id : undefined,
          amount: String(tx.amount),
          accountId: tx.accountId,
          note: tx.note,
        }),
      );
    }
    return [newRow()];
  });
  const [categoryId, setCategoryId] = useState(source?.categoryId ?? "");
  const [amount, setAmount] = useState(source ? String(source.amount) : "");
  const [accountId, setAccountId] = useState(source?.accountId ?? "");
  const [toAccountId, setToAccountId] = useState(source?.toAccountId ?? "");
  const [date, setDate] = useState(
    isEditing
      ? (source?.date ?? defaultDate(month))
      : initial
        ? today()
        : defaultDate(month),
  );
  const [note, setNote] = useState(source?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const positioned = useRef(false);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (positioned.current || !anchor) return;

    const element = dialogRef.current;
    if (!element) return;

    positioned.current = true;

    const rect = element.getBoundingClientRect();
    const margin = 8;
    const gap = 10;
    const spaceBelow =
      window.innerHeight - anchor.top - anchor.height - gap - margin;
    const spaceAbove = anchor.top - gap - margin;

    let top: number;
    if (rect.height <= spaceBelow) {
      top = anchor.top + anchor.height + gap;
    } else if (rect.height <= spaceAbove) {
      top = anchor.top - gap - rect.height;
    } else {
      top = clampOffset(
        rect.top,
        margin,
        window.innerHeight - margin - rect.height,
      );
    }

    const left = clampOffset(
      anchor.left + anchor.width / 2 - rect.width / 2,
      margin,
      window.innerWidth - margin - rect.width,
    );

    setOffset({ x: left - rect.left, y: top - rect.top });
  }, [anchor]);

  useEffect(() => {
    function onResize() {
      const element = dialogRef.current;
      if (!element) return;

      const bounds = getDialogBounds(element, offset);
      setOffset((current) => ({
        x: clampOffset(current.x, bounds.minX, bounds.maxX),
        y: clampOffset(current.y, bounds.minY, bounds.maxY),
      }));
    }

    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [offset]);

  function onDragStart(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;

    const element = dialogRef.current;
    if (!element) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      ...getDialogBounds(element, offset),
    };
  }

  function onDragMove(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;

    setOffset({
      x: clampOffset(
        current.originX + event.clientX - current.startX,
        current.minX,
        current.maxX,
      ),
      y: clampOffset(
        current.originY + event.clientY - current.startY,
        current.minY,
        current.maxY,
      ),
    });
  }

  function onDragEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    drag.current = null;
  }

  // Derived defaults: no effects needed when lists load or type changes.
  const filteredCategories = categories.filter((c) => c.kind === type);

  function resolveAccountId(id: string) {
    return accounts.some((a) => a.id === id) ? id : (accounts[0]?.id ?? "");
  }

  function resolveCategoryId(id: string) {
    return filteredCategories.some((c) => c.id === id)
      ? id
      : (filteredCategories[0]?.id ?? "");
  }

  function updateRow(key: string, patch: Partial<Omit<AmountRow, "key">>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function addRow() {
    setRows((current) => [...current, newRow()]);
  }

  function removeRow(key: string) {
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.key !== key) : current,
    );
  }

  function handleTypeChange(next: TransactionType) {
    if (next === type) return;

    if (next === "transfer") {
      const first = rows[0];
      if (first) {
        setAmount(first.amount);
        setAccountId(first.accountId);
        setNote(first.note);
      }
    } else if (type === "transfer") {
      setRows((current) => {
        const first = current[0];
        if (!first) return [newRow({ amount, accountId, note })];
        if (
          current.length === 1 &&
          first.amount === "" &&
          first.accountId === "" &&
          first.note === ""
        ) {
          return [{ ...first, amount, accountId, note }];
        }
        return current;
      });
    }

    setType(next);
  }

  const selectedAccountId = resolveAccountId(accountId);
  const selectedCategoryId = resolveCategoryId(categoryId);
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

    if (type !== "transfer") {
      if (!selectedCategoryId) {
        setError("Choose a category");
        return;
      }

      const inputs: TransactionInput[] = [];

      for (let index = 0; index < rows.length; index += 1) {
        const row = rows[index];
        const rowAmount = Number(row.amount);

        if (!Number.isFinite(rowAmount) || rowAmount <= 0) {
          setError(`Row ${index + 1}: enter an amount greater than 0`);
          return;
        }

        const rowAccountId = resolveAccountId(row.accountId);
        if (!rowAccountId) {
          setError("Create an account first");
          return;
        }

        inputs.push({
          type,
          amount: rowAmount,
          accountId: rowAccountId,
          categoryId: selectedCategoryId,
          toAccountId: null,
          date,
          note: row.note.trim(),
        });
      }

      setSaving(true);

      try {
        if (isEditing) {
          const savedIds = new Set(rows.map((row) => row.id));
          for (const old of transactions ?? []) {
            if (!savedIds.has(old.id)) {
              await onDelete?.(old.id);
            }
          }

          for (let index = 0; index < rows.length; index += 1) {
            if (rows[index].id) {
              await onUpdate?.(rows[index].id as string, inputs[index]);
            } else {
              await onCreate(inputs[index]);
            }
          }
        } else {
          for (const input of inputs) {
            await onCreate(input);
          }
        }

        if (keepOpen) {
          setRows([newRow()]);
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
      return;
    }

    const amountValue = Number(amount);
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      setError("Enter an amount greater than 0");
      return;
    }

    if (!selectedAccountId) {
      setError("Create an account first");
      return;
    }

    if (!selectedToAccountId) {
      setError("Choose a destination account");
      return;
    }

    const transferInput: TransactionInput = {
      type,
      amount: amountValue,
      accountId: selectedAccountId,
      categoryId: null,
      toAccountId: selectedToAccountId,
      date,
      note: note.trim(),
    };

    setSaving(true);

    try {
      if (isEditing && source?.id) {
        await onUpdate?.(source.id, transferInput);
      } else {
        await onCreate(transferInput);
      }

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
    <div
      className="dialog-backdrop"
      role="presentation"
      onDoubleClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? "Edit transaction" : "Add transaction"}
        style={{ left: offset.x, top: offset.y }}
      >
        <div
          className="dialog-header"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
        >
          <h2>{isEditing ? "Edit transaction" : "Add transaction"}</h2>
        </div>

        <form className="tx-form" onSubmit={handleSubmit}>
          <select
            aria-label="Type"
            value={type}
            onChange={(event) =>
              handleTypeChange(event.target.value as TransactionType)
            }
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="transfer">Transfer</option>
          </select>

          <DatePicker value={date} locale={locale} onChange={setDate} />

          {type !== "transfer" && (
            <select
              className="full"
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

          {type === "transfer" ? (
            <div className="tx-transfer">
              <div className="tx-transfer-row">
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
              </div>

              <input
                type="text"
                className="tx-transfer-note"
                placeholder="Note (optional)"
                aria-label="Note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </div>
          ) : (
            <div className="tx-rows">
              {rows.map((row, index) => {
                const rowAccountId = resolveAccountId(row.accountId);
                const showRemove = rows.length > 1;

                return (
                  <div
                    key={row.key}
                    className={`tx-amount-row${showRemove ? " has-remove" : ""}`}
                  >
                    <select
                      aria-label={`Account row ${index + 1}`}
                      value={rowAccountId}
                      onChange={(event) =>
                        updateRow(row.key, { accountId: event.target.value })
                      }
                    >
                      {accounts.length === 0 && (
                        <option value="">No account</option>
                      )}
                      {accounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {account.name}
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Amount"
                      aria-label={`Amount row ${index + 1}`}
                      value={row.amount}
                      onChange={(event) =>
                        updateRow(row.key, { amount: event.target.value })
                      }
                      autoFocus={index === 0}
                    />

                    <input
                      type="text"
                      placeholder="Note (optional)"
                      aria-label={`Note row ${index + 1}`}
                      value={row.note}
                      onChange={(event) =>
                        updateRow(row.key, { note: event.target.value })
                      }
                    />

                    {showRemove && (
                      <button
                        type="button"
                        className="tx-remove-row"
                        onClick={() => removeRow(row.key)}
                        aria-label={`Remove row ${index + 1}`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}

              <button type="button" className="tx-add-row" onClick={addRow}>
                + Add row
              </button>
            </div>
          )}

          {error && (
            <p className="tx-error" role="alert">
              {error}
            </p>
          )}

          <div className="tx-form-actions">
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            {!isEditing && (
              <button
                type="submit"
                name="intent"
                value="continue"
                disabled={saving}
              >
                Continue
              </button>
            )}
            {isEditing && (
              <button
                type="button"
                onClick={() => onDuplicate?.(transactions)}
              >
                Duplicate
              </button>
            )}
            <button type="submit" name="intent" value="add" disabled={saving}>
              {saving ? "Saving…" : isEditing ? "Save" : "Add"}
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
  const [duplicateOf, setDuplicateOf] = useState<Transaction[] | null>(null);
  const [editing, setEditing] = useState<Transaction[] | null>(null);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accounts = accountsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const groups = groupByDate(transactionsQuery.data ?? []);

  async function handleDelete(ids: string[]) {
    setError(null);

    try {
      for (const id of ids) {
        await deleteTx.mutateAsync(id);
      }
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
                  {group.groups.map((txGroup) => (
                    <div key={txGroup[0].id} className="tx-row">
                      <div className="tx-lines">
                        {txGroup.map((tx, index) => (
                          <div key={tx.id} className="tx-line">
                            <span>
                              {tx.accountName}
                              {tx.type === "transfer"
                                ? ` → ${tx.toAccountName}`
                                : ""}
                            </span>
                            <span>
                              {index === 0
                                ? (tx.categoryName ??
                                  (tx.type === "transfer"
                                    ? "Transfer"
                                    : "—"))
                                : ""}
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
                          </div>
                        ))}
                      </div>
                      <span className="tx-actions">
                        <button
                          type="button"
                          onClick={(event) => {
                            setAnchor(toAnchorRect(event.currentTarget));
                            setEditing(txGroup);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="danger"
                          onClick={() =>
                            handleDelete(txGroup.map((tx) => tx.id))
                          }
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
        onClick={(event) => {
          setAnchor(toAnchorRect(event.currentTarget));
          setDuplicateOf(null);
          setAdding(true);
        }}
      >
        Add Transaction
      </button>

      {adding && (
        <TransactionDialog
          month={month}
          locale={locale}
          anchor={anchor}
          initial={duplicateOf ?? undefined}
          accounts={accounts}
          categories={categories}
          onClose={() => {
            setAdding(false);
            setDuplicateOf(null);
            setAnchor(null);
          }}
          onCreate={(input) => createTx.mutateAsync(input)}
        />
      )}

      {editing && (
        <TransactionDialog
          month={month}
          locale={locale}
          anchor={anchor}
          transactions={editing}
          accounts={accounts}
          categories={categories}
          onClose={() => {
            setEditing(null);
            setAnchor(null);
          }}
          onDuplicate={(txs) => {
            setEditing(null);
            setDuplicateOf(txs);
            setAdding(true);
          }}
          onCreate={(input) => createTx.mutateAsync(input)}
          onUpdate={(id, input) => updateTx.mutateAsync({ id, input })}
          onDelete={(id) => deleteTx.mutateAsync(id)}
        />
      )}
    </section>
  );
}
