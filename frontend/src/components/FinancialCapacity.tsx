import Decimal from "decimal.js";
import { Link } from "react-router-dom";
import { useGoalFinances } from "../hooks/queries";
import { useCurrencyStore } from "../lib/currency";
import { fmtMoney } from "../lib/money";
import type { Currency } from "../lib/types";

export default function FinancialCapacity({ currency, showLink = false }: { currency?: Currency; showLink?: boolean }) {
  const query = useGoalFinances();
  const { displayCurrency } = useCurrencyStore();
  const unit = currency ?? displayCurrency;
  const key = unit === "ARS" ? "ars" : "usd";
  if (query.isPending) return <div className="rounded-xl border border-slate-800 p-4 text-sm text-slate-400">Calculando tu capacidad de ahorro...</div>;
  if (query.isError) return <div role="alert" className="rounded-xl border border-rose-800 p-4 text-sm text-rose-300">No pudimos calcular tu capacidad de ahorro. <button className="underline" onClick={() => void query.refetch()}>Reintentar</button></div>;
  const data = query.data;
  const committed = data.committed[key];
  const available = committed === null ? null : new Decimal(data.capacity[key]).minus(committed);
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Tu capacidad de ahorro · {unit}</h2>
        {showLink && <Link to="/goals" className="text-sm text-brand-400 hover:underline">Organizar mis metas →</Link>}
      </div>
      {data.months === 0 ? (
        <p className="mt-3 text-sm text-slate-400">Todavía no hay meses cerrados con movimientos pagados. Registrá ingresos y gastos para estimar cuánto podés destinar a tus metas.</p>
      ) : <>
        <p className="mt-1 text-xs text-slate-400">Promedio de {data.months} meses cerrados ({data.from} a {data.to}). Solo ingresos y gastos pagados; excluye transferencias. Los meses sin actividad dentro del período cuentan como cero.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Ingreso mensual promedio" value={fmtMoney(data.averageIncome[key], unit)} />
          <Metric label="Gasto mensual promedio" value={fmtMoney(data.averageExpense[key], unit)} />
          <Metric label="Capacidad de ahorro estimada" value={fmtMoney(data.capacity[key], unit)} />
          <Metric label="Aportes a metas activas / mes" value={committed === null ? "Sin conversión disponible" : fmtMoney(committed, unit)} />
        </div>
        <p className={`mt-4 text-sm ${available?.lt(0) ? "text-amber-300" : "text-slate-300"}`}>
          {available === null ? "Falta una cotización válida para sumar las metas en distintas monedas."
            : available.lt(0) ? `Tus metas requieren ${fmtMoney(available.abs(), unit)} más por mes que tu ahorro promedio. Revisá los aportes o las fechas.`
            : `Margen mensual después de tus metas: ${fmtMoney(available, unit)}.`}
        </p>
        {new Decimal(data.averageNet[key]).lt(0) && <p className="mt-1 text-sm text-amber-300">Tus gastos promedio superan tus ingresos en {fmtMoney(new Decimal(data.averageNet[key]).abs(), unit)} al mes.</p>}
        {data.confidence === "limited" && <p className="mt-2 text-xs text-amber-300">Hay menos de tres meses de historial; esta estimación puede variar mucho.</p>}
      </>}
      <p className="mt-2 text-xs text-slate-500">Depende de los movimientos que registraste. Las metas en otra moneda se convierten al blue disponible; los promedios usan los valores históricos guardados.</p>
    </section>
  );
}

const Metric = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg bg-slate-950/60 p-3"><p className="text-xs text-slate-400">{label}</p><p className="mt-1 text-lg font-semibold tabular-nums">{value}</p></div>
);
