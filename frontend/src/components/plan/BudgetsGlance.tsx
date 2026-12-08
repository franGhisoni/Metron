import { Link } from "react-router-dom";
import clsx from "clsx";
import { useBudgets } from "../../hooks/queries";
import { useActiveSpace } from "../../lib/space";
import { fmtMoney } from "../../lib/money";
import { ProgressBar } from "../ui/motion";
import { PanelCard } from "../reports/Charts";

/** Panel card: the budgets closest to their limit this month. */
export function BudgetsGlance() {
  const now = new Date();
  const { scopedParams } = useActiveSpace();
  const budgetsQ = useBudgets(now.getFullYear(), now.getMonth() + 1, scopedParams);
  const data = budgetsQ.data;
  if (!data) return null;

  const rows = data.items
    .map((item) => {
      const limit = Number(item.amount);
      const spent = Number(item.currency === "ARS" ? item.spent.ars : item.spent.usd);
      return { item, limit, spent, ratio: limit > 0 ? spent / limit : 0 };
    })
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 4);

  const link = (
    <Link to="/plan" className="shrink-0 text-xs text-brand-300 hover:text-brand-200">
      {rows.length ? "Ver todos" : "Crear"}
    </Link>
  );

  if (!rows.length) {
    if (!data.canEdit) return null;
    return (
      <PanelCard title="Presupuestos" subtitle="Poné topes por categoría y seguí el ritmo del mes." action={link}>
        <p className="text-sm text-slate-500">Todavía no hay presupuestos en este espacio.</p>
      </PanelCard>
    );
  }

  return (
    <PanelCard title="Presupuestos" subtitle={`${Math.round(data.monthElapsed * 100)}% del mes transcurrido`} action={link}>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {rows.map(({ item, limit, spent, ratio }) => (
          <div key={item.id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate text-slate-200">
                {item.icon} {item.categoryName}
              </span>
              <span className={clsx("shrink-0 text-xs tabular-nums", ratio > 1 ? "text-rose-300" : "text-slate-400")}>
                {fmtMoney(spent, item.currency)} / {fmtMoney(limit, item.currency)}
              </span>
            </div>
            <ProgressBar
              ratio={ratio}
              barClassName={clsx(
                "h-full rounded-full bg-gradient-to-r",
                ratio > 1
                  ? "from-rose-500 to-rose-400"
                  : ratio > data.monthElapsed + 0.12
                    ? "from-amber-400 to-amber-300"
                    : "from-brand-400 to-brand-300"
              )}
            />
          </div>
        ))}
      </div>
    </PanelCard>
  );
}
