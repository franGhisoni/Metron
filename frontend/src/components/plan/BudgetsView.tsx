import { useMemo, useState } from "react";
import clsx from "clsx";
import Decimal from "decimal.js";
import { AnimatePresence, motion } from "motion/react";
import { useBudgets, useCategories, useDeleteBudget, useRates, useSaveBudget } from "../../hooks/queries";
import { convertStoredAmount, useCurrencyStore } from "../../lib/currency";
import { useActiveSpace } from "../../lib/space";
import { fmtMoney } from "../../lib/money";
import type { BudgetItem, Currency, DualAmount, UnbudgetedCategory } from "../../lib/types";
import { CountUp, EASE_OUT } from "../ui/motion";
import { ModalBackdrop } from "../ui/Modal";

/** Same rule as the server: categories match by name, ignoring case and accents. */
export const categoryKey = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

const pickDual = (dual: DualAmount, currency: Currency) => (currency === "ARS" ? dual.ars : dual.usd);

/** Rounds a suggestion up to a figure people would type: 47.310 → 48.000. */
const niceRoundUp = (value: number) => {
  if (value <= 0) return 0;
  const step = value >= 1_000_000 ? 50_000 : value >= 100_000 ? 5_000 : value >= 10_000 ? 1_000 : value >= 1_000 ? 100 : 10;
  return Math.ceil(value / step) * step;
};

type Status = { label: string; tone: "ok" | "warn" | "bad" | "done" };

const TONE: Record<Status["tone"], { chip: string; bar: string }> = {
  ok: { chip: "bg-brand-400/10 text-brand-300", bar: "from-brand-400 to-brand-300" },
  done: { chip: "bg-brand-400/10 text-brand-300", bar: "from-brand-400 to-brand-300" },
  warn: { chip: "bg-amber-400/10 text-amber-300", bar: "from-amber-400 to-amber-300" },
  bad: { chip: "bg-rose-400/10 text-rose-300", bar: "from-rose-500 to-rose-400" },
};

const budgetStatus = (spent: number, committed: number, limit: number, pace: number, isPast: boolean): Status => {
  if (limit <= 0) return { label: "Sin límite", tone: "ok" };
  if (spent > limit) return { label: "Excedido", tone: "bad" };
  if (isPast) return { label: "Cumplido", tone: "done" };
  if (spent + committed > limit) return { label: "Se va a pasar", tone: "warn" };
  if (pace > 0.05 && spent / limit > pace + 0.12) return { label: "Gastando rápido", tone: "warn" };
  return { label: "En ritmo", tone: "ok" };
};

type EditorState =
  | { mode: "create"; categoryName?: string; suggestion?: DualAmount }
  | { mode: "edit"; item: BudgetItem };

export function BudgetsView({ year, month }: { year: number; month: number }) {
  const { scopedParams, spaceId } = useActiveSpace();
  const { displayCurrency } = useCurrencyStore();
  const budgetsQ = useBudgets(year, month, scopedParams);
  const ratesQ = useRates();
  const [editor, setEditor] = useState<EditorState | null>(null);

  const rate = ratesQ.data?.rates.blue ?? null;
  const data = budgetsQ.data;
  const now = new Date();
  const isPast = new Date(year, month, 1) <= new Date(now.getFullYear(), now.getMonth(), 1);
  const isPastMonth = isPast && !(year === now.getFullYear() && month === now.getMonth() + 1);
  const pace = data?.monthElapsed ?? 0;

  const toDisplay = (amount: string, currency: Currency) =>
    rate ? Number(convertStoredAmount(amount, currency, displayCurrency, rate)) : currency === displayCurrency ? Number(amount) : 0;

  const totals = useMemo(() => {
    if (!data) return null;
    let limit = 0;
    let spent = 0;
    let committed = 0;
    for (const item of data.items) {
      limit += toDisplay(item.amount, item.currency);
      spent += Number(pickDual(item.spent, displayCurrency));
      committed += Number(pickDual(item.committed, displayCurrency));
    }
    const unbudgetedSpent = data.unbudgeted.reduce((acc, item) => acc + Number(pickDual(item.spent, displayCurrency)), 0);
    return { limit, spent, committed, unbudgetedSpent };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, displayCurrency, rate]);

  if (budgetsQ.isLoading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-36 w-full rounded-2xl" />
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }
  if (!data || !totals) {
    return <div className="card p-6 text-sm text-slate-400">No pudimos cargar los presupuestos.</div>;
  }

  const remaining = totals.limit - totals.spent;
  const overallRatio = totals.limit > 0 ? totals.spent / totals.limit : 0;
  const committedRatio = totals.limit > 0 ? totals.committed / totals.limit : 0;

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-brand-400/10 blur-3xl" />
        <div className="relative grid gap-5 md:grid-cols-[1.2fr_1fr] md:items-end">
          <div>
            <div className="text-xs uppercase tracking-[0.16em] text-slate-400">
              {data.items.length ? (remaining >= 0 ? "Te queda para gastar" : "Te pasaste por") : "Sin presupuestos todavía"}
            </div>
            {data.items.length ? (
              <CountUp
                value={Math.abs(remaining)}
                format={(n) => fmtMoney(n, displayCurrency)}
                className={clsx(
                  "mt-2 block font-display text-4xl font-semibold tracking-tight",
                  remaining >= 0 ? "text-slate-50" : "text-rose-300"
                )}
              />
            ) : (
              <p className="mt-2 max-w-md text-sm text-slate-400">
                Poné un tope mensual a las categorías que más te importan. Metron te avisa si vas más rápido de lo que
                da el mes.
              </p>
            )}
            {data.items.length > 0 && (
              <p className="mt-1 text-sm text-slate-500">
                {fmtMoney(totals.spent, displayCurrency)} gastado de {fmtMoney(totals.limit, displayCurrency)}
                {totals.committed > 0 && ` · ${fmtMoney(totals.committed, displayCurrency)} por pagar`}
              </p>
            )}
          </div>

          {data.items.length > 0 && (
            <div>
              <StackedBar ratio={overallRatio} committedRatio={committedRatio} pace={isPastMonth ? null : pace} tone={overallRatio > 1 ? "bad" : overallRatio > pace + 0.12 && !isPastMonth ? "warn" : "ok"} tall />
              <div className="mt-2 flex justify-between text-xs text-slate-500">
                <span>{Math.round(overallRatio * 100)}% usado</span>
                {!isPastMonth && pace > 0 && pace < 1 && <span>{Math.round(pace * 100)}% del mes</span>}
              </div>
            </div>
          )}
        </div>

        {data.canEdit && (
          <div className="relative mt-5 flex flex-wrap gap-2">
            <button onClick={() => setEditor({ mode: "create" })} className="btn-primary rounded-xl px-4 py-2 text-sm">
              Nuevo presupuesto
            </button>
            {totals.unbudgetedSpent > 0 && (
              <span className="tile px-3 py-2 text-xs text-slate-400">
                {fmtMoney(totals.unbudgetedSpent, displayCurrency)} gastado fuera de presupuesto
              </span>
            )}
          </div>
        )}
      </div>

      {/* Budgets */}
      {data.items.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          <AnimatePresence initial={false}>
            {data.items.map((item, index) => {
              const limit = Number(item.amount);
              const spent = Number(pickDual(item.spent, item.currency));
              const committed = Number(pickDual(item.committed, item.currency));
              const status = budgetStatus(spent, committed, limit, pace, isPastMonth);
              const left = limit - spent;
              return (
                <motion.button
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay: index * 0.04 } }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  onClick={() => data.canEdit && setEditor({ mode: "edit", item })}
                  disabled={!data.canEdit}
                  className="card tile-hover group p-4 text-left disabled:cursor-default"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
                        style={{ backgroundColor: `${item.color}22`, boxShadow: `inset 0 0 0 1px ${item.color}33` }}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-100">{item.categoryName}</div>
                        <div className="text-xs text-slate-500">
                          {fmtMoney(spent, item.currency)} de {fmtMoney(limit, item.currency)}
                        </div>
                      </div>
                    </div>
                    <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", TONE[status.tone].chip)}>
                      {status.label}
                    </span>
                  </div>

                  <div className="mt-4">
                    <StackedBar
                      ratio={limit ? spent / limit : 0}
                      committedRatio={limit ? committed / limit : 0}
                      pace={isPastMonth ? null : pace}
                      tone={status.tone}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={left >= 0 ? "text-slate-400" : "text-rose-300"}>
                      {left >= 0 ? `Quedan ${fmtMoney(left, item.currency)}` : `Pasado por ${fmtMoney(-left, item.currency)}`}
                    </span>
                    <span className="text-slate-500">
                      {committed > 0
                        ? `${fmtMoney(committed, item.currency)} por pagar`
                        : Number(pickDual(item.average, item.currency)) > 0
                          ? `Prom. ${fmtMoney(Number(pickDual(item.average, item.currency)), item.currency)}`
                          : ""}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Categories with spending and no budget */}
      {data.unbudgeted.length > 0 && (
        <div className="card p-5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-slate-100">Sin presupuesto</h2>
            <span className="text-xs text-slate-500">Gasto del mes · promedio de los 3 anteriores</span>
          </div>
          <ul className="mt-3 divide-y divide-white/[0.04]">
            {data.unbudgeted.slice(0, 10).map((item) => (
              <UnbudgetedRow
                key={item.categoryId}
                item={item}
                currency={displayCurrency}
                canEdit={data.canEdit}
                onBudget={() =>
                  setEditor({
                    mode: "create",
                    categoryName: item.categoryName,
                    // No history yet: start from what this month already carries.
                    suggestion:
                      Number(item.average.ars) > 0
                        ? item.average
                        : {
                            ars: String(Number(item.spent.ars) + Number(item.committed.ars)),
                            usd: String(Number(item.spent.usd) + Number(item.committed.usd)),
                          },
                  })
                }
              />
            ))}
          </ul>
        </div>
      )}

      {editor && (
        <BudgetEditor state={editor} groupId={spaceId} budgeted={data.items} onClose={() => setEditor(null)} />
      )}
    </div>
  );
}

function UnbudgetedRow({
  item,
  currency,
  canEdit,
  onBudget,
}: {
  item: UnbudgetedCategory;
  currency: Currency;
  canEdit: boolean;
  onBudget: () => void;
}) {
  const spent = Number(pickDual(item.spent, currency));
  const committed = Number(pickDual(item.committed, currency));
  const average = Number(pickDual(item.average, currency));
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="text-lg">{item.icon}</span>
        <span className="truncate text-sm text-slate-200">{item.categoryName}</span>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <div className="text-right text-xs">
          <div className="text-slate-200">
            {fmtMoney(spent, currency)}
            {committed > 0 && <span className="text-slate-500"> + {fmtMoney(committed, currency)} por pagar</span>}
          </div>
          <div className="text-slate-500">{average > 0 ? `prom. ${fmtMoney(average, currency)}` : "nuevo"}</div>
        </div>
        {canEdit && (
          <button onClick={onBudget} className="btn-soft rounded-lg px-2.5 py-1 text-xs">
            Presupuestar
          </button>
        )}
      </div>
    </li>
  );
}

/** Paid part solid, pending part translucent, and a tick where the month is. */
function StackedBar({
  ratio,
  committedRatio,
  pace,
  tone,
  tall,
}: {
  ratio: number;
  committedRatio: number;
  pace: number | null;
  tone: Status["tone"];
  tall?: boolean;
}) {
  const spentPct = Math.min(1, Math.max(0, ratio)) * 100;
  const committedPct = Math.min(100 - spentPct, Math.max(0, committedRatio) * 100);
  return (
    <div
      className={clsx(
        "relative overflow-hidden rounded-full bg-slate-950 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]",
        tall ? "h-3" : "h-2"
      )}
    >
      <motion.div
        className="absolute inset-y-0 rounded-full bg-white/15"
        initial={{ left: 0, width: 0 }}
        animate={{ left: `${spentPct}%`, width: `${committedPct}%` }}
        transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.15 }}
        style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,0.12) 0 4px, transparent 4px 8px)" }}
      />
      <motion.div
        className={clsx("absolute inset-y-0 left-0 rounded-full bg-gradient-to-r", TONE[tone].bar)}
        initial={{ width: 0 }}
        animate={{ width: `${spentPct}%` }}
        transition={{ duration: 0.8, ease: EASE_OUT }}
      />
      {pace !== null && pace > 0 && pace < 1 && (
        <div
          className="absolute inset-y-0 w-0.5 bg-slate-200/70"
          style={{ left: `calc(${pace * 100}% - 1px)` }}
          title="Hoy"
        />
      )}
    </div>
  );
}

function BudgetEditor({
  state,
  groupId,
  budgeted,
  onClose,
}: {
  state: EditorState;
  groupId: string | null;
  budgeted: BudgetItem[];
  onClose: () => void;
}) {
  const { displayCurrency } = useCurrencyStore();
  const categoriesQ = useCategories();
  const save = useSaveBudget();
  const remove = useDeleteBudget();

  const editing = state.mode === "edit" ? state.item : null;
  const budgetedKeys = new Set(budgeted.map((item) => categoryKey(item.categoryName)));
  // Budgets point at one of the user's own categories; in a space the match is by name.
  const options = (categoriesQ.data ?? []).filter(
    (c) => c.type === "expense" && (!budgetedKeys.has(categoryKey(c.name)) || c.id === editing?.categoryId)
  );
  const presetId =
    editing?.categoryId ??
    (state.mode === "create" && state.categoryName
      ? options.find((c) => categoryKey(c.name) === categoryKey(state.categoryName!))?.id
      : undefined);

  const [categoryId, setCategoryId] = useState<string>(presetId ?? "");
  const [currency, setCurrency] = useState<Currency>(editing?.currency ?? displayCurrency);
  const suggestionDual = editing?.average ?? (state.mode === "create" ? state.suggestion : undefined);
  const suggestion = suggestionDual ? niceRoundUp(Number(pickDual(suggestionDual, currency))) : 0;
  const [amount, setAmount] = useState<string>(
    editing ? new Decimal(editing.amount).toString() : suggestion > 0 ? String(suggestion) : ""
  );
  const [error, setError] = useState<string | null>(null);

  const effectiveCategoryId = categoryId || presetId || "";
  const valid = !!effectiveCategoryId && /^\d+(\.\d{1,2})?$/.test(amount) && Number(amount) > 0;

  const submit = async () => {
    if (!valid) return;
    setError(null);
    try {
      await save.mutateAsync({ categoryId: effectiveCategoryId, amount, currency, groupId });
      onClose();
    } catch {
      setError("No se pudo guardar el presupuesto.");
    }
  };

  const onDelete = async () => {
    if (!editing) return;
    try {
      await remove.mutateAsync(editing.id);
      onClose();
    } catch {
      setError("No se pudo eliminar.");
    }
  };

  return (
    <ModalBackdrop onClose={onClose}>
      <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4">
          <div className="font-display text-lg font-semibold text-slate-100">
            {editing ? `Presupuesto de ${editing.categoryName}` : "Nuevo presupuesto"}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {groupId
              ? "Tope mensual del espacio. Cuenta lo que carga cada miembro en esa categoría."
              : "Tope mensual para tus cuentas personales. Se repite todos los meses."}
          </p>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {!editing && (
            <label className="block text-sm">
              <span className="mb-1 block text-xs text-slate-400">Categoría</span>
              <select
                className="field w-full px-3 py-2 text-sm"
                value={effectiveCategoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                autoFocus={!presetId}
              >
                <option value="">Elegí una categoría…</option>
                {options.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
              {state.mode === "create" && state.categoryName && !presetId && (
                <span className="mt-1 block text-xs text-amber-300">
                  No tenés una categoría llamada “{state.categoryName}”. Creala en Ajustes o elegí otra.
                </span>
              )}
            </label>
          )}

          <div>
            <span className="mb-1 block text-xs text-slate-400">Tope por mes</span>
            <div className="flex gap-2">
              <input
                className="field w-full px-3 py-2 text-lg tabular-nums"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(",", ".").replace(/[^\d.]/g, ""))}
                placeholder="0"
                autoFocus={!!presetId || !!editing}
              />
              <div className="segmented shrink-0">
                {(["ARS", "USD"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCurrency(c)}
                    className={clsx(
                      "rounded-lg px-2.5 py-1 text-xs font-medium",
                      currency === c ? "pill-active text-white" : "text-slate-400"
                    )}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            {suggestion > 0 && String(suggestion) !== amount && (
              <button
                type="button"
                onClick={() => setAmount(String(suggestion))}
                className="mt-2 rounded-lg bg-white/5 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/10"
              >
                Usar promedio: {fmtMoney(suggestion, currency)}
              </button>
            )}
          </div>

          {error && <p className="text-sm text-rose-300">{error}</p>}

          <div className="flex items-center justify-between gap-2 pt-1">
            {editing ? (
              <button
                type="button"
                onClick={() => void onDelete()}
                disabled={remove.isPending}
                className="rounded-xl px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10"
              >
                Quitar
              </button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="btn-soft rounded-xl px-4 py-2 text-sm">
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!valid || save.isPending}
                className="btn-primary rounded-xl px-4 py-2 text-sm disabled:opacity-50"
              >
                {save.isPending ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  );
}
