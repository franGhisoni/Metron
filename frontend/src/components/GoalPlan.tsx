import { useState, type FormEvent } from "react";
import Decimal from "decimal.js";
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useGoalCheckIn } from "../hooks/queries";
import { fmtMoney } from "../lib/money";
import type { SavingsGoal } from "../lib/types";

const statusLabel: Record<string, string> = {
  reached: "Objetivo alcanzado", on_track: "Llegás con este plan", behind: "Falta ajustar el plan", overdue: "Plazo vencido o sin cierres disponibles",
  no_date: "Elegí una fecha para evaluar el plan", paused: "Plan pausado", wishlist: "Por planificar", completed: "Completada",
};

export default function GoalPlan({ goal }: { goal: SavingsGoal }) {
  const [expanded, setExpanded] = useState(false);
  const [balance, setBalance] = useState(goal.currentAmount);
  const [error, setError] = useState("");
  const checkIn = useGoalCheckIn();
  const plan = goal.plan;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{1,18}(\.\d{1,6})?$/.test(balance)) { setError("Ingresá un saldo válido, mayor o igual a cero."); return; }
    try { await checkIn.mutateAsync({ id: goal.id, balance }); setError(""); }
    catch { setError("No se pudo registrar el saldo. Intentá nuevamente."); }
  };
  const chart = plan.projection.map((point) => ({ month: point.month, "Con rendimiento": Number(point.balance), "Solo aportes": Number(point.withoutInterest) }));
  const money = (value: string | null) => value === null ? "Sin estimación" : fmtMoney(value, goal.currency);
  return (
    <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
      <p className={`text-sm font-medium ${["behind", "overdue"].includes(plan.status) ? "text-amber-300" : "text-brand-400"}`}>{statusLabel[plan.status] ?? plan.status}</p>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <Stat label="Aporte mensual previsto" value={money(goal.monthlyContribution)} />
        <Stat label="Rendimiento anual estimado (TEA)" value={`${goal.annualReturnPct}%`} />
        <Stat label="Aporte mensual para llegar" value={money(plan.requiredMonthly)} />
        <Stat label="Llegada estimada con tu aporte" value={plan.estimatedMonth ?? "No se alcanza en 30 años"} />
      </div>
      {plan.projectedAtTarget !== null && <p className="text-xs text-slate-400">Al plazo objetivo: {money(plan.projectedAtTarget)}.{new Decimal(plan.targetGap ?? 0).gt(0) ? ` Faltarían ${money(plan.targetGap)}.` : ""}</p>}
      <button type="button" onClick={() => { setExpanded(!expanded); setBalance(goal.currentAmount); }} aria-expanded={expanded} className="rounded-md border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800">
        {expanded ? "Ocultar seguimiento" : "Registrar avance y ver proyección"}
      </button>
      {expanded && <div className="space-y-4">
        <form onSubmit={save} className="space-y-2 rounded-lg bg-slate-950/60 p-3">
          <label className="block text-sm">Saldo total ahorrado este mes ({goal.currency})
            <input aria-label={`Saldo mensual de ${goal.name}`} inputMode="decimal" value={balance} onChange={(event) => { setBalance(event.target.value); checkIn.reset(); }} className="mt-2 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2" />
          </label>
          <p className="text-xs text-slate-400">Plan al cierre del mes: {money(plan.expectedThisMonth)}. Ingresá el saldo total, incluyendo aportes, retiros y rendimiento real. No mueve dinero entre cuentas.</p>
          <button disabled={checkIn.isPending} className="rounded-md bg-brand-600 px-3 py-2 text-sm disabled:opacity-50">{checkIn.isPending ? "Guardando..." : plan.checkedThisMonth ? "Corregir saldo del mes" : "Registrar saldo del mes"}</button>
          <p className="text-xs text-slate-500">Durante el mes el registro es provisional; podés corregirlo. La proyección lo toma como saldo de cierre y continúa desde el mes siguiente.</p>
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
          {checkIn.isSuccess && <p role="status" className="text-sm text-emerald-400">Saldo registrado. Se actualizó tu proyección.</p>}
        </form>
        <div>
          <h4 className="text-sm font-medium">Proyección desde tu saldo actual</h4>
          <div className="mt-3 h-56" role="img" aria-label={`Proyección de ${goal.name} con rendimiento y solo aportes`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart} margin={{ left: 0, right: 8, top: 10, bottom: 5 }}>
                <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
                <XAxis dataKey="month" minTickGap={45} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <YAxis width={58} tickFormatter={(v: number) => new Intl.NumberFormat("es-AR", { notation: "compact" }).format(v)} tick={{ fill: "#94a3b8", fontSize: 10 }} />
                <Tooltip formatter={(value: number) => fmtMoney(value, goal.currency)} contentStyle={{ background: "#020617", borderColor: "#334155" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <ReferenceLine y={Number(goal.targetAmount)} stroke="#fbbf24" strokeDasharray="4 4" label={{ value: "Meta", fill: "#fbbf24", fontSize: 12 }} />
                <Line dataKey="Con rendimiento" stroke="#2dd4bf" dot={false} strokeWidth={2} />
                <Line dataKey="Solo aportes" stroke="#94a3b8" dot={false} strokeDasharray="4 4" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500">TEA convertida a tasa mensual; aportes al cierre de mes. Se muestran hasta 60 meses. Es una simulación: no acredita intereses ni ajusta por inflación, impuestos o comisiones.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="mb-2 text-left text-sm font-medium">Seguimiento mensual · últimos 12 meses</caption>
            <thead className="text-slate-500"><tr><th className="py-2 pr-3">Mes</th><th className="pr-3">Plan</th><th className="pr-3">Saldo real</th><th>Estado</th></tr></thead>
            <tbody>{plan.history.map((row) => <tr key={row.month} className="border-t border-slate-800 text-slate-300">
              <td className="py-2 pr-3 whitespace-nowrap">{row.month}</td>
              <td className="pr-3 whitespace-nowrap">{row.planned === null ? "—" : money(row.planned)}</td>
              <td className="pr-3 whitespace-nowrap">{row.actual === null ? "—" : money(row.actual)}</td>
              <td className={row.status === "behind" ? "text-amber-300" : ""}>{row.status === "unrecorded" ? "Sin registro" : row.status === "in_progress" ? "En curso" : row.status === "met" ? "Cumplido" : "Por debajo"}{row.delta !== null && <span className="block text-slate-500">{money(row.delta)}</span>}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </div>}
    </div>
  );
}

const Stat = ({ label, value }: { label: string; value: string }) => <div><p className="text-xs text-slate-500">{label}</p><p className="mt-1 tabular-nums">{value}</p></div>;
