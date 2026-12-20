import { formatMonthLabel } from "../lib/dates";

type DashboardProps = {
  month: string;
};

export default function Dashboard({ month }: DashboardProps) {
  return (
    <div className="card pad-1">
      <h2>Dashboard</h2>
      <div>{formatMonthLabel(month, "en-IN")}</div>
    </div>
  );
}
