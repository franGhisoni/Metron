import { useMemo } from "react";
import FinancialCapacity from "../components/FinancialCapacity";
import { Link } from "react-router-dom";
import { BudgetsGlance } from "../components/plan/BudgetsGlance";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { CountUp, ProgressBar, Reveal, Stagger } from "../components/ui/motion";
import Decimal from "decimal.js";
import {
  useAccounts,
  useCashflowForecast,
  useCategories,
  useMonthlySeries,
  useMonthlySummary,
  useNetWorthHistory,
  useRates,
} from "../hooks/queries";
import { useCurrencyStore } from "../lib/currency";
import { useActiveSpace } from "../lib/space";
import { fmtMoney, fmtPct } from "../lib/money";
import {
  formatShortDate,
  getCashflowTotals,
  getExpenseBreakdown,
  getMonthlySeriesChartData,
  getNetWorthChartData,
  getTransactionAmountForDisplay,
} from "../lib/reporting";
import {
  CategoryExpenseDonut,
  MonthlyIncomeExpenseChart,
  NetWorthHistoryChart,
  PanelCard,
} from "../components/reports/Charts";

export default function DashboardPage() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const { displayCurrency } = useCurrencyStore();
  const { space: selectedGroup, spaceId, scopedParams } = useActiveSpace();

  const accountsQ = useAccounts();
  const categoriesQ = useCategories(spaceId);
  const summaryQ = useMonthlySummary(year, month, scopedParams);
  const seriesQ = useMonthlySeries(12, scopedParams);
  const historyQ = useNetWorthHistory(12, scopedParams);
  const cashflowQ = useCashflowForecast(30, scopedParams);
  const ratesQ = useRates();
  const isGroupScoped = !!selectedGroup;

  const accountNames = useMemo(
    () => new Map((accountsQ.data ?? []).map((account) => [account.id, account.name] as const)),
    [accountsQ.data]
  );
  const currentNetWorth = historyQ.data?.items[historyQ.data.items.length - 1]?.netWorth ?? null;
  const monthlyNet = summaryQ.data
    ? (displayCurrency === "ARS" ? summaryQ.data.net.ars : summaryQ.data.net.usd)
    : null;
  const mirrorCurrency = displayCurrency === "ARS" ? "USD" : "ARS";

  const monthlySeries = useMemo(
    () => getMonthlySeriesChartData(seriesQ.data?.items, displayCurrency),
    [seriesQ.data?.items, displayCurrency]
  );
  const netWorthSeries = useMemo(
    () => getNetWorthChartData(historyQ.data?.items, displayCurrency),
    [historyQ.data?.items, displayCurrency]
  );
  const categoryBreakdown = useMemo(
    () => getExpenseBreakdown(summaryQ.data, categoriesQ.data, displayCurrency).slice(0, 6),
    [summaryQ.data, categoriesQ.data, displayCurrency]
  );
  const cashflowTotals = useMemo(
    () => getCashflowTotals(cashflowQ.data?.items, displayCurrency),
    [cashflowQ.data?.items, displayCurrency]
  );

  const pick = (dual: { ars: string; usd: string } | null | undefined, currency = displayCurrency) =>
    dual ? Number(currency === "ARS" ? dual.ars : dual.usd) : null;
  const monthLabel = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(now);
  const savingsRate = summaryQ.data?.savingsRate ?? null;

  return (
    <Stagger className="space-y-5">
      <Reveal className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
            {isGroupScoped ? `Espacio ${selectedGroup?.name}` : "Personal"}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-50">Panel</h1>
          <p className="mt-1 text-sm text-slate-400">
            {isGroupScoped
              ? `Todo lo que cargan ${selectedGroup?.members.length === 1 ? "su único miembro" : `sus ${selectedGroup?.members.length} miembros`}.`
              : "Tus cuentas personales. Cambiá de espacio arriba para ver Hogar, tu negocio u otros."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="tile px-3 py-1.5 text-slate-400">
            Dólar blue{" "}
            <span className="font-semibold text-slate-100">
              {ratesQ.data ? fmtMoney(ratesQ.data.rates.blue, "ARS") : "…"}
            </span>
          </span>
          <span className="tile px-3 py-1.5 capitalize text-slate-400">
            {monthLabel} {year}
          </span>
        </div>
      </Reveal>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Reveal className="col-span-2 lg:row-span-2">
          <div className="card relative flex h-full flex-col overflow-hidden p-5 sm:p-6">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-iris-500/20 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 left-10 h-40 w-40 rounded-full bg-brand-400/10 blur-3xl" />
            <div className="relative text-xs uppercase tracking-[0.16em] text-slate-400">
              {isGroupScoped ? "Resultado acumulado" : "Patrimonio"}
            </div>
            <div className="relative mt-2">
              {currentNetWorth ? (
                <CountUp
                  value={pick(currentNetWorth) ?? 0}
                  format={(n) => fmtMoney(n, displayCurrency)}
                  className={
                    "font-display text-4xl font-semibold tracking-tight sm:text-5xl " +
                    ((pick(currentNetWorth) ?? 0) < 0 ? "text-rose-300" : "text-slate-50")
                  }
                />
              ) : (
                <div className="skeleton h-12 w-64" />
              )}
            </div>
            <div className="relative mt-2 text-sm text-slate-500">
              {currentNetWorth ? `≈ ${fmtMoney(pick(currentNetWorth, mirrorCurrency) ?? 0, mirrorCurrency)}` : " "}
            </div>
            <div className="relative mt-auto h-24 pt-4">
              <Sparkline data={netWorthSeries} />
            </div>
          </div>
        </Reveal>
        <Reveal>
          <Kpi label={`Ingresos de ${monthLabel}`} value={pick(summaryQ.data?.income)} currency={displayCurrency} tone="pos" />
        </Reveal>
        <Reveal>
          <Kpi label={`Gastos de ${monthLabel}`} value={pick(summaryQ.data?.expense)} currency={displayCurrency} tone="neg" />
        </Reveal>
        <Reveal>
          <Kpi
            label="Balance del mes"
            value={monthlyNet !== null ? Number(monthlyNet) : null}
            currency={displayCurrency}
            tone={monthlyNet && new Decimal(monthlyNet).lt(0) ? "neg" : "pos"}
          />
        </Reveal>
        <Reveal>
          <div className="card h-full p-4">
            <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400 sm:text-xs">Tasa de ahorro</div>
            {summaryQ.data ? (
              <>
                <div className="mt-2 font-display text-lg font-semibold text-slate-50 sm:text-2xl">{fmtPct(savingsRate)}</div>
                <ProgressBar ratio={Math.max(0, savingsRate ?? 0)} className="mt-3 h-2 overflow-hidden rounded-full bg-slate-950 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]" />
              </>
            ) : (
              <div className="skeleton mt-3 h-8 w-24" />
            )}
          </div>
        </Reveal>
      </section>

      <Reveal>
        <BudgetsGlance />
      </Reveal>

      {!isGroupScoped && (
        <Reveal>
          <FinancialCapacity showLink />
        </Reveal>
      )}

      <Reveal className="grid gap-4 xl:grid-cols-2">
        <PanelCard
          title="Ingresos vs gastos"
          subtitle="Últimos 12 meses, en la moneda elegida arriba."
        >
          <MonthlyIncomeExpenseChart data={monthlySeries} currency={displayCurrency} />
        </PanelCard>
        <PanelCard
          title={isGroupScoped ? "Resultado acumulado" : "Patrimonio neto"}
          subtitle={
            isGroupScoped
              ? "Acumulado mensual de ingresos menos gastos del espacio."
              : "Reconstruido mes a mes desde tus saldos y movimientos."
          }
        >
          <NetWorthHistoryChart data={netWorthSeries} currency={displayCurrency} />
        </PanelCard>
      </Reveal>

      <Reveal className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <PanelCard
          title={`Gastos por categoría · ${monthLabel}`}
          subtitle="Cómo se reparte lo que gastaste este mes."
        >
          <CategoryExpenseDonut items={categoryBreakdown} currency={displayCurrency} />
        </PanelCard>

        <PanelCard
          title="Próximos 30 días"
          subtitle="Cobros y pagos pendientes o programados."
          className="h-full"
          action={
            <Link to="/plan?vista=calendario" className="shrink-0 text-xs text-brand-300 hover:text-brand-200">
              Calendario
            </Link>
          }
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <MiniStat
              label="Ingresos esperados"
              value={fmtMoney(cashflowTotals.income, displayCurrency)}
              tone="pos"
            />
            <MiniStat
              label="Compromisos"
              value={fmtMoney(cashflowTotals.commitments, displayCurrency)}
              tone="neg"
            />
          </div>

          <div className="space-y-2">
            {(cashflowQ.data?.items ?? []).slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="tile flex items-center justify-between gap-3 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm text-slate-100">
                    {item.description || accountNames.get(item.accountId) || "Movimiento sin descripción"}
                  </div>
                  <div className="text-xs text-slate-400">
                    {accountNames.get(item.accountId) || "Cuenta"} · {formatShortDate(item.dueDate ?? item.transactionDate)} · {item.status === "scheduled" ? "programado" : item.status === "pending" ? "pendiente" : item.status}
                  </div>
                </div>
                <div
                  className={
                    "text-sm font-semibold " +
                    (item.type === "income" ? "text-brand-300" : "text-orange-300")
                  }
                >
                  {fmtMoney(getTransactionAmountForDisplay(item, displayCurrency), displayCurrency)}
                </div>
              </div>
            ))}

            {!cashflowQ.data?.items?.length ? (
              <div className="rounded-xl border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-500">
                No hay movimientos pendientes o programados en esta ventana.
              </div>
            ) : null}
          </div>
        </PanelCard>
      </Reveal>
    </Stagger>
  );
}

const Kpi = ({
  label,
  value,
  currency,
  tone,
}: {
  label: string;
  value: number | null;
  currency: "ARS" | "USD";
  tone?: "pos" | "neg";
}) => (
  <div className="card group h-full p-4 transition-transform duration-300 hover:-translate-y-0.5">
    <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-slate-400 sm:text-xs">
      <span
        className={
          "h-1.5 w-1.5 rounded-full " +
          (tone === "pos" ? "bg-brand-400 shadow-[0_0_8px_#3dd3b0]" : tone === "neg" ? "bg-orange-400 shadow-[0_0_8px_#fb923c]" : "bg-slate-400")
        }
      />
      {label}
    </div>
    {value === null ? (
      <div className="skeleton mt-3 h-8 w-32" />
    ) : (
      <CountUp
        value={value}
        format={(n) => fmtMoney(n, currency)}
        className={
          "mt-2 block truncate font-display text-lg font-semibold sm:text-2xl " +
          (tone === "neg" ? "text-orange-300" : tone === "pos" ? "text-brand-300" : "text-slate-50")
        }
      />
    )}
  </div>
);

/** Small area line of the patrimonio, drawn once without axes. */
const Sparkline = ({ data }: { data: Array<{ label: string; value: number }> }) => {
  if (data.length < 2) return null;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="spark-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9b8cff" stopOpacity={0.4} />
            <stop offset="100%" stopColor="#9b8cff" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="spark-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6ee5c6" />
            <stop offset="100%" stopColor="#9b8cff" />
          </linearGradient>
        </defs>
        <Area
          type="monotone"
          dataKey="value"
          stroke="url(#spark-stroke)"
          strokeWidth={2.5}
          fill="url(#spark-fill)"
          dot={false}
          isAnimationActive
          animationDuration={1400}
          animationEasing="ease-out"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};

const MiniStat = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "pos" | "neg";
}) => (
  <div className="tile p-3">
    <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
    <div
      className={
        "mt-1 text-sm font-semibold " +
        (tone === "pos" ? "text-emerald-400" : tone === "neg" ? "text-orange-300" : "text-slate-100")
      }
    >
      {value}
    </div>
  </div>
);
