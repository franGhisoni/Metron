import { useMemo, useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useAccounts, useCalendar, useCategories, useRates, useUpdateTransaction } from "../../hooks/queries";
import { convertStoredAmount, useCurrencyStore } from "../../lib/currency";
import { useActiveSpace } from "../../lib/space";
import { fmtMoney } from "../../lib/money";
import type { CardCalendarEvent, Currency, Transaction } from "../../lib/types";
import { CountUp, EASE_OUT } from "../ui/motion";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

type CalEvent =
  | {
      kind: "income" | "expense";
      key: string;
      day: string;
      amount: number;
      tx: Transaction;
      /** Not generated yet: a future occurrence of a recurring movement. */
      virtual: boolean;
    }
  | { kind: "close" | "due"; key: string; day: string; amount: number; card: CardCalendarEvent; settled: boolean };

const dayKey = (iso: string) => iso.slice(0, 10);
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const compactFormatters = {
  ARS: new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }),
  USD: new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }),
};
const fmtCompact = (n: number, currency: Currency) =>
  `${currency === "USD" ? "US$" : "$"}${compactFormatters[currency].format(n)}`;

const KIND_STYLE = {
  income: { dot: "bg-brand-400", text: "text-brand-300", icon: "↓", chip: "bg-brand-400/10 text-brand-300" },
  expense: { dot: "bg-rose-400", text: "text-rose-300", icon: "↑", chip: "bg-rose-400/10 text-rose-300" },
  due: { dot: "bg-iris-400", text: "text-iris-300", icon: "▣", chip: "bg-iris-400/10 text-iris-300" },
  close: { dot: "bg-slate-500", text: "text-slate-400", icon: "◌", chip: "bg-white/5 text-slate-400" },
} as const;

const STATUS_LABEL = { paid: "Pagado", pending: "Pendiente", scheduled: "Programado" } as const;

const isUnsettled = (e: CalEvent) =>
  e.kind === "due" ? !e.settled : e.kind === "close" ? false : e.tx.status !== "paid";

export function CalendarView({ year, month }: { year: number; month: number }) {
  const { scopedParams, spaceId, canWrite } = useActiveSpace();
  const { displayCurrency } = useCurrencyStore();
  const ratesQ = useRates();
  const accountsQ = useAccounts();
  const categoriesQ = useCategories(spaceId);
  const update = useUpdateTransaction();
  const [selected, setSelected] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Monday-first weeks covering the month.
  const grid = useMemo(() => {
    const first = new Date(Date.UTC(year, month - 1, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
    const start = new Date(first.getTime() - offset * DAY_MS);
    const days = Array.from({ length: cells }, (_, i) => new Date(start.getTime() + i * DAY_MS));
    return {
      days,
      from: start.toISOString(),
      to: new Date(start.getTime() + cells * DAY_MS - 1).toISOString(),
      monthPrefix: `${year}-${String(month).padStart(2, "0")}`,
    };
  }, [year, month]);

  const calendarQ = useCalendar(grid.from, grid.to, scopedParams);
  const rate = ratesQ.data?.rates.blue ?? null;

  const toDisplay = (ars: string, usd: string) => {
    if (displayCurrency === "ARS") {
      return Number(ars) + (rate ? Number(convertStoredAmount(usd, "USD", "ARS", rate)) : 0);
    }
    return Number(usd) + (rate ? Number(convertStoredAmount(ars, "ARS", "USD", rate)) : 0);
  };

  const events = useMemo(() => {
    const data = calendarQ.data;
    if (!data) return [] as CalEvent[];
    const list: CalEvent[] = [];
    for (const tx of data.items) {
      if (tx.type === "transfer") continue;
      list.push({
        kind: tx.type,
        key: tx.id,
        day: dayKey(tx.dueDate ?? tx.transactionDate),
        amount: Number(displayCurrency === "ARS" ? tx.amountArs : tx.amountUsd),
        tx,
        virtual: tx.id.startsWith("forecast:"),
      });
    }
    for (const card of data.cards) {
      const statement = toDisplay(card.statement.ars, card.statement.usd);
      const paid = toDisplay(card.paid.ars, card.paid.usd);
      if (card.closeInRange) {
        list.push({ kind: "close", key: `close:${card.accountId}:${card.closeDate}`, day: dayKey(card.closeDate), amount: statement, card, settled: false });
      }
      if (card.dueInRange && statement > 0) {
        list.push({
          kind: "due",
          key: `due:${card.accountId}:${card.dueDate}`,
          day: dayKey(card.dueDate),
          amount: statement,
          card,
          settled: paid >= statement * 0.999,
        });
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarQ.data, displayCurrency, rate]);

  const byDay = useMemo(() => {
    const map = new Map<string, CalEvent[]>();
    for (const event of events) {
      const bucket = map.get(event.day) ?? [];
      bucket.push(event);
      map.set(event.day, bucket);
    }
    const order = { due: 0, expense: 1, income: 2, close: 3 } as const;
    for (const bucket of map.values()) bucket.sort((a, b) => order[a.kind] - order[b.kind] || b.amount - a.amount);
    return map;
  }, [events]);

  const totals = useMemo(() => {
    let toPay = 0;
    let toCollect = 0;
    let paid = 0;
    for (const event of events) {
      if (!event.day.startsWith(grid.monthPrefix)) continue;
      if (event.kind === "expense") {
        if (event.tx.status === "paid") paid += event.amount;
        else toPay += event.amount;
      } else if (event.kind === "income" && event.tx.status !== "paid") {
        toCollect += event.amount;
      } else if (event.kind === "due" && !event.settled) {
        toPay += event.amount - toDisplay(event.card.paid.ars, event.card.paid.usd);
      }
    }
    return { toPay, toCollect, paid };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, grid.monthPrefix, rate, displayCurrency]);

  const accountName = useMemo(
    () => new Map((accountsQ.data ?? []).map((a) => [a.id, a.name] as const)),
    [accountsQ.data]
  );
  const categoryById = useMemo(
    () => new Map((categoriesQ.data ?? []).map((c) => [c.id, c] as const)),
    [categoriesQ.data]
  );

  const today = todayKey();
  // Without a selected day the agenda lists the month from today on (or all of a past/future month).
  const agendaDays = useMemo(() => {
    if (selected) return [selected];
    const keys = [...byDay.keys()].filter((k) => k.startsWith(grid.monthPrefix)).sort();
    if (grid.monthPrefix !== today.slice(0, 7)) return keys;
    // Current month: what is still unpaid from earlier days, then today on.
    return keys.filter((k) => k >= today || (byDay.get(k) ?? []).some(isUnsettled));
  }, [selected, byDay, grid.monthPrefix, today]);

  const markPaid = async (tx: Transaction) => {
    setActionError(null);
    try {
      await update.mutateAsync({ id: tx.id, status: "paid" });
    } catch {
      setActionError("No se pudo marcar como pagado. Puede que no tengas permiso sobre ese movimiento.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
        <SummaryTile label="Por pagar" value={totals.toPay} currency={displayCurrency} tone="text-rose-300" loading={calendarQ.isLoading} />
        <SummaryTile label="Por cobrar" value={totals.toCollect} currency={displayCurrency} tone="text-brand-300" loading={calendarQ.isLoading} />
        <SummaryTile label="Ya pagado" value={totals.paid} currency={displayCurrency} tone="text-slate-100" loading={calendarQ.isLoading} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="card min-w-0 p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-0.5 pb-2 text-center sm:gap-1 text-[11px] uppercase tracking-wider text-slate-500">
            {WEEKDAYS.map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
            {grid.days.map((date, index) => {
              const key = date.toISOString().slice(0, 10);
              const inMonth = key.startsWith(grid.monthPrefix);
              const dayEvents = byDay.get(key) ?? [];
              const outflow = dayEvents.reduce(
                (acc, e) => (e.kind === "expense" || (e.kind === "due" && !e.settled) ? acc + e.amount : acc),
                0
              );
              const isToday = key === today;
              const isSelected = key === selected;
              return (
                <motion.button
                  key={key}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: EASE_OUT, delay: Math.min(index * 0.008, 0.3) }}
                  onClick={() => setSelected(isSelected ? null : key)}
                  className={clsx(
                    "relative flex aspect-square min-w-0 flex-col rounded-xl p-1 text-left transition-colors sm:aspect-[1.1] sm:p-2",
                    isSelected
                      ? "bg-iris-500/15 ring-1 ring-iris-400/50"
                      : inMonth
                        ? "bg-white/[0.02] hover:bg-white/[0.06]"
                        : "opacity-35 hover:opacity-60"
                  )}
                  aria-label={`${date.getUTCDate()} ${dayEvents.length ? `, ${dayEvents.length} movimientos` : ""}`}
                  aria-pressed={isSelected}
                >
                  <span
                    className={clsx(
                      "flex h-6 w-6 items-center justify-center rounded-full text-xs",
                      isToday ? "bg-gradient-to-br from-brand-300 to-brand-500 font-semibold text-slate-950" : "text-slate-300"
                    )}
                  >
                    {date.getUTCDate()}
                  </span>
                  {dayEvents.length > 0 && (
                    <>
                      <div className="mt-auto flex flex-wrap gap-0.5">
                        {dayEvents.slice(0, 4).map((e) => (
                          <span
                            key={e.key}
                            className={clsx(
                              "h-1.5 w-1.5 rounded-full",
                              KIND_STYLE[e.kind].dot,
                              (e.kind === "expense" || e.kind === "income") && e.tx.status !== "paid" && "opacity-50 ring-1 ring-current",
                              e.kind === "due" && e.settled && "opacity-40"
                            )}
                          />
                        ))}
                      </div>
                      {outflow > 0 && (
                        <span className="mt-0.5 hidden truncate text-[10px] tabular-nums text-slate-400 sm:block">
                          −{fmtCompact(outflow, displayCurrency)}
                        </span>
                      )}
                    </>
                  )}
                </motion.button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] text-slate-500">
            <Legend className="bg-rose-400" label="Gasto" />
            <Legend className="bg-brand-400" label="Ingreso" />
            <Legend className="bg-iris-400" label="Vence tarjeta" />
            <Legend className="bg-slate-500" label="Cierre tarjeta" />
            <span>Punto hueco: todavía no pagado</span>
          </div>
        </div>

        <div className="card flex min-w-0 max-h-[38rem] flex-col p-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-100">
              {selected
                ? new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
                    new Date(`${selected}T12:00:00Z`)
                  )
                : grid.monthPrefix === today.slice(0, 7)
                  ? "Lo que viene"
                  : "Agenda del mes"}
            </h2>
            {selected && (
              <button onClick={() => setSelected(null)} className="text-xs text-slate-400 hover:text-slate-200">
                Ver todo
              </button>
            )}
          </div>
          {actionError && <p className="mt-2 text-xs text-rose-300">{actionError}</p>}

          <div className="-mx-1 mt-3 flex-1 space-y-4 overflow-y-auto px-1">
            {calendarQ.isLoading ? (
              Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-12 rounded-xl" />)
            ) : agendaDays.every((d) => !(byDay.get(d)?.length)) ? (
              <p className="py-8 text-center text-sm text-slate-500">
                {selected ? "Nada este día." : "No hay nada agendado. Los movimientos pendientes, recurrentes y las tarjetas aparecen acá."}
              </p>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                {agendaDays.map((day) => {
                  const list = byDay.get(day) ?? [];
                  if (!list.length) return null;
                  return (
                    <motion.div
                      key={day}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                    >
                      {!selected && (
                        <div className="mb-1.5 text-[11px] uppercase tracking-wider text-slate-500">
                          {day === today
                            ? "Hoy"
                            : (day < today ? "Atrasado · " : "") +
                              new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
                                new Date(`${day}T12:00:00Z`)
                              )}
                        </div>
                      )}
                      <ul className="space-y-1.5">
                        {list.map((event) => (
                          <AgendaRow
                            key={event.key}
                            event={event}
                            currency={displayCurrency}
                            accountName={accountName}
                            categoryById={categoryById}
                            canWrite={canWrite}
                            onMarkPaid={markPaid}
                            busy={update.isPending && update.variables?.id === (event.kind === "income" || event.kind === "expense" ? event.tx.id : "")}
                          />
                        ))}
                      </ul>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  currency,
  tone,
  loading,
}: {
  label: string;
  value: number;
  currency: Currency;
  tone: string;
  loading: boolean;
}) {
  return (
    <div className="card flex items-center justify-between gap-3 px-4 py-3 sm:block sm:p-4">
      <div className="text-[11px] uppercase tracking-[0.14em] text-slate-500">{label}</div>
      {loading ? (
        <div className="skeleton h-6 w-24 sm:mt-2" />
      ) : (
        <CountUp
          value={value}
          format={(n) => fmtMoney(n, currency)}
          className={clsx("block truncate font-display text-lg font-semibold tabular-nums sm:mt-1 sm:text-xl", tone)}
        />
      )}
    </div>
  );
}

const Legend = ({ className, label }: { className: string; label: string }) => (
  <span className="flex items-center gap-1.5">
    <span className={clsx("h-1.5 w-1.5 rounded-full", className)} />
    {label}
  </span>
);

function AgendaRow({
  event,
  currency,
  accountName,
  categoryById,
  canWrite,
  onMarkPaid,
  busy,
}: {
  event: CalEvent;
  currency: Currency;
  accountName: Map<string, string>;
  categoryById: Map<string, { name: string; icon: string }>;
  canWrite: boolean;
  onMarkPaid: (tx: Transaction) => void;
  busy: boolean;
}) {
  const style = KIND_STYLE[event.kind];

  if (event.kind === "close" || event.kind === "due") {
    const { card } = event;
    const parts = [
      Number(card.statement.ars) > 0 ? fmtMoney(card.statement.ars, "ARS") : null,
      Number(card.statement.usd) > 0 ? fmtMoney(card.statement.usd, "USD") : null,
    ].filter(Boolean);
    return (
      <li className="tile flex items-center gap-3 px-3 py-2.5">
        <span className={clsx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm", style.chip)}>{style.icon}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm text-slate-100">
            {event.kind === "due" ? `Vence ${card.accountName}` : `Cierra ${card.accountName}`}
          </div>
          <div className="truncate text-xs text-slate-500">
            {event.kind === "due"
              ? event.settled
                ? "Resumen pagado"
                : parts.length ? `Resumen ${parts.join(" + ")}` : "Resumen sin consumos"
              : parts.length ? `Lleva ${parts.join(" + ")}` : "Sin consumos en este ciclo"}
          </div>
        </div>
        {event.kind === "due" && (
          <span className={clsx("shrink-0 text-sm font-medium tabular-nums", event.settled ? "text-slate-500 line-through" : style.text)}>
            {fmtMoney(event.amount, currency)}
          </span>
        )}
      </li>
    );
  }

  const { tx } = event;
  const category = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  const title = tx.description || category?.name || (tx.type === "income" ? "Ingreso" : "Gasto");
  const isPaid = tx.status === "paid";
  const canMark = !isPaid && !event.virtual && canWrite && !tx.external?.readOnly;
  return (
    <li className={clsx("tile flex items-center gap-3 px-3 py-2.5", isPaid && "opacity-70")}>
      <span className={clsx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm", style.chip)}>
        {category?.icon ?? style.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-slate-100">{title}</div>
        <div className="flex items-center gap-1.5 truncate text-xs text-slate-500">
          <span>{event.virtual ? "Previsto" : STATUS_LABEL[tx.status]}</span>
          {tx.external && <span className="rounded bg-iris-400/10 px-1 text-[10px] text-iris-300">{tx.external.provider === "pepper" ? "Pepper" : tx.external.provider}</span>}
          {(tx.recurringParentId || tx.isRecurring) && <span title="Recurrente">↻</span>}
          <span className="truncate">· {accountName.get(tx.accountId) ?? "Cuenta"}</span>
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className={clsx("text-sm font-medium tabular-nums", style.text)}>
          {tx.type === "income" ? "+" : "−"}
          {fmtMoney(event.amount, currency)}
        </span>
        {canMark && (
          <button
            onClick={() => onMarkPaid(tx)}
            disabled={busy}
            className="rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10 disabled:opacity-50"
          >
            {busy ? "…" : tx.type === "income" ? "Marcar cobrado" : "Marcar pagado"}
          </button>
        )}
      </div>
    </li>
  );
}
