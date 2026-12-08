import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import clsx from "clsx";
import { motion } from "motion/react";
import { useActiveSpace } from "../lib/space";
import { BudgetsView } from "../components/plan/BudgetsView";
import { CalendarView } from "../components/plan/CalendarView";

const VIEWS = [
  { key: "presupuestos", label: "Presupuestos" },
  { key: "calendario", label: "Calendario" },
] as const;
type ViewKey = (typeof VIEWS)[number]["key"];

/** "2026-12" ⇄ {year, month}; invalid or missing values fall back to today. */
const parseMonth = (value: string | null) => {
  const match = value?.match(/^(\d{4})-(\d{2})$/);
  const now = new Date();
  if (!match) return { year: now.getFullYear(), month: now.getMonth() + 1 };
  const month = Number(match[2]);
  if (month < 1 || month > 12) return { year: now.getFullYear(), month: now.getMonth() + 1 };
  return { year: Number(match[1]), month };
};

const monthParam = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

export default function PlanPage() {
  const [params, setParams] = useSearchParams();
  const view: ViewKey = params.get("vista") === "calendario" ? "calendario" : "presupuestos";
  const { year, month } = parseMonth(params.get("mes"));
  const { space } = useActiveSpace();

  // View and month live in the URL, so a reload or a shared link keeps them.
  const update = (next: { vista?: ViewKey; year?: number; month?: number }) => {
    const p = new URLSearchParams(params);
    if (next.vista) p.set("vista", next.vista);
    if (next.year && next.month) {
      const now = new Date();
      const isCurrent = next.year === now.getFullYear() && next.month === now.getMonth() + 1;
      if (isCurrent) p.delete("mes");
      else p.set("mes", monthParam(next.year, next.month));
    }
    setParams(p, { replace: true });
  };

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    update({ year: d.getFullYear(), month: d.getMonth() + 1 });
  };

  const monthLabel = useMemo(
    () => `${new Intl.DateTimeFormat("es-AR", { month: "long" }).format(new Date(year, month - 1, 1))} ${year}`,
    [year, month]
  );
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;

  return (
    <div className="stagger space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">
            {space ? `Espacio ${space.name}` : "Personal"}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-slate-50">Plan</h1>
          <p className="mt-1 text-sm text-slate-400">
            {view === "presupuestos"
              ? "Cuánto querés gastar por categoría y cómo vas en el mes."
              : "Lo que vence y lo que entra, día por día."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented" role="tablist" aria-label="Vista">
            {VIEWS.map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => update({ vista: item.key })}
                  className={clsx(
                    "relative rounded-lg px-3 py-1.5 text-sm",
                    active ? "text-white" : "text-slate-400 hover:text-slate-200"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="plan-view-pill"
                      className="pill-active absolute inset-0 rounded-lg"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  )}
                  <span className="relative">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="tile flex items-center gap-1 px-1 py-1">
            <button
              onClick={() => shiftMonth(-1)}
              className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/5 hover:text-slate-100"
              aria-label="Mes anterior"
            >
              ‹
            </button>
            <span className="min-w-[8.5rem] text-center text-sm capitalize text-slate-200">{monthLabel}</span>
            <button
              onClick={() => shiftMonth(1)}
              className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/5 hover:text-slate-100"
              aria-label="Mes siguiente"
            >
              ›
            </button>
            {!isCurrentMonth && (
              <button
                onClick={() => update({ year: now.getFullYear(), month: now.getMonth() + 1 })}
                className="rounded-lg px-2 py-1 text-xs text-brand-300 hover:bg-white/5"
              >
                Hoy
              </button>
            )}
          </div>
        </div>
      </div>

      {view === "presupuestos" ? (
        <BudgetsView year={year} month={month} />
      ) : (
        <CalendarView year={year} month={month} />
      )}
    </div>
  );
}
