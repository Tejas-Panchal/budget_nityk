import { useQuery } from "@tanstack/react-query";
import { getSettings } from "../lib/api";
import { formatMoney } from "../lib/format";
import { useSummary } from "../hooks/useSummary";
import MonthPicker from "./MonthPicker";

type NavbarProps = {
  month: string;
  onMonthChange: (month: string) => void;
};

export default function Navbar({ month, onMonthChange }: NavbarProps) {
  const summary = useSummary(month);
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });

  const currency = settings.data?.currency ?? "INR";
  const locale = settings.data?.locale ?? "en-IN";
  const data = summary.data;

  const netClass = !data
    ? undefined
    : data.net > 0
      ? "text-income"
      : data.net < 0
        ? "text-expense"
        : undefined;

  return (
    <header className="navbar">
      <div className="navbar-stats">
        <div className="navbar-stat">
          <span>Total balance</span>
          <strong>
            {data ? formatMoney(data.balance, currency, locale) : "—"}
          </strong>
        </div>
        <div className="navbar-stat">
          <span>Income</span>
          <strong className="text-income">
            {data ? formatMoney(data.income, currency, locale) : "—"}
          </strong>
        </div>
        <div className="navbar-stat">
          <span>Expense</span>
          <strong className="text-expense">
            {data ? formatMoney(data.expense, currency, locale) : "—"}
          </strong>
        </div>
        <div className="navbar-stat">
          <span>Net</span>
          <strong className={netClass}>
            {data ? formatMoney(data.net, currency, locale) : "—"}
          </strong>
        </div>
      </div>

      <MonthPicker month={month} locale={locale} onChange={onMonthChange} />
    </header>
  );
}
