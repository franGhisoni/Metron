import type { ReactNode } from "react";
import clsx from "clsx";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { fmtMoney } from "../../lib/money";
import type { Currency } from "../../lib/types";
import { CountUp, ProgressBar } from "../ui/motion";

const compactFormatter = new Intl.NumberFormat("es-AR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const axisTick = (value: number) => compactFormatter.format(value);

export const CHART = {
  income: "#3dd3b0",
  expense: "#ff8a65",
  line: "#9b8cff",
  grid: "rgba(255,255,255,0.05)",
  tick: { fill: "#6f7a8f", fontSize: 11 },
  // Draw-in: bars rise and areas sweep once, on mount.
  duration: 900,
} as const;

export const PanelCard = ({
  title,
  subtitle,
  children,
  className,
  action,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) => (
  <section className={clsx("card p-4 sm:p-5", className)}>
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold text-slate-100">{title}</h2>
        {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
    {children}
  </section>
);

export const EmptyChartState = ({ message }: { message: string }) => (
  <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-700/80 text-sm text-slate-500">
    <svg viewBox="0 0 48 24" className="h-6 w-12 opacity-60" fill="none" aria-hidden>
      <path d="M2 20 L14 12 L24 16 L36 6 L46 10" stroke="url(#empty-line)" strokeWidth="2" strokeLinecap="round" />
      <defs>
        <linearGradient id="empty-line" x1="0" x2="48" y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3dd3b0" />
          <stop offset="1" stopColor="#9b8cff" />
        </linearGradient>
      </defs>
    </svg>
    {message}
  </div>
);

/** Glass tooltip shared by every chart. */
export const ChartTooltip = ({
  active,
  payload,
  label,
  currency,
  names,
}: TooltipProps<number, string> & { currency: Currency; names?: Record<string, string> }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/[0.06] bg-slate-950/85 px-3 py-2 text-xs shadow-[0_12px_30px_-10px_rgba(0,0,0,0.8)] backdrop-blur-md">
      {label ? <div className="mb-1 text-slate-400">{label}</div> : null}
      {payload.map((entry) => (
        <div key={String(entry.dataKey ?? entry.name)} className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: (entry.payload as { color?: string })?.color ?? entry.color }}
          />
          <span className="text-slate-300">{names?.[String(entry.dataKey)] ?? entry.name}</span>
          <span className="ml-auto pl-3 font-semibold text-slate-50">{fmtMoney(Number(entry.value ?? 0), currency)}</span>
        </div>
      ))}
    </div>
  );
};

const LegendDot = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1.5 text-xs text-slate-400">
    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }} />
    {label}
  </span>
);

export const MonthlyIncomeExpenseChart = ({
  data,
  currency,
}: {
  data: Array<{ label: string; income: number; expense: number }>;
  currency: Currency;
}) => {
  if (!data.length) return <EmptyChartState message="Todavía no hay movimientos para graficar." />;

  return (
    <div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={4} barCategoryGap="28%">
            <defs>
              <linearGradient id="bar-income" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6ee5c6" />
                <stop offset="100%" stopColor="#1fb99a" stopOpacity={0.55} />
              </linearGradient>
              <linearGradient id="bar-expense" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffab91" />
                <stop offset="100%" stopColor="#f4511e" stopOpacity={0.5} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="label" tick={CHART.tick} axisLine={false} tickLine={false} minTickGap={18} interval="preserveStartEnd" />
            <YAxis tickFormatter={axisTick} tick={CHART.tick} axisLine={false} tickLine={false} width={48} />
            <Tooltip
              cursor={{ fill: "rgba(255,255,255,0.03)", radius: 10 }}
              content={<ChartTooltip currency={currency} names={{ income: "Ingresos", expense: "Gastos" }} />}
            />
            <Bar
              dataKey="income"
              fill="url(#bar-income)"
              radius={[8, 8, 3, 3]}
              maxBarSize={18}
              animationDuration={CHART.duration}
              animationEasing="ease-out"
            />
            <Bar
              dataKey="expense"
              fill="url(#bar-expense)"
              radius={[8, 8, 3, 3]}
              maxBarSize={18}
              animationBegin={150}
              animationDuration={CHART.duration}
              animationEasing="ease-out"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex justify-center gap-4">
        <LegendDot color={CHART.income} label="Ingresos" />
        <LegendDot color={CHART.expense} label="Gastos" />
      </div>
    </div>
  );
};

export const NetWorthHistoryChart = ({
  data,
  currency,
}: {
  data: Array<{ label: string; value: number }>;
  currency: Currency;
}) => {
  if (!data.length) return <EmptyChartState message="Todavía no hay patrimonio histórico para mostrar." />;
  const last = data[data.length - 1]?.value ?? 0;
  const negative = last < 0;
  const stroke = negative ? CHART.expense : CHART.line;

  return (
    <div className="h-[17.5rem]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="area-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={negative ? "#ffab91" : "#6ee5c6"} />
              <stop offset="100%" stopColor={stroke} />
            </linearGradient>
            <filter id="line-glow" x="-10%" y="-30%" width="120%" height="160%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="label" tick={CHART.tick} axisLine={false} tickLine={false} minTickGap={18} interval="preserveStartEnd" />
          <YAxis tickFormatter={axisTick} tick={CHART.tick} axisLine={false} tickLine={false} width={48} />
          <Tooltip
            cursor={{ stroke: "rgba(255,255,255,0.12)", strokeDasharray: "4 4" }}
            content={<ChartTooltip currency={currency} names={{ value: "Patrimonio" }} />}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke="url(#area-stroke)"
            strokeWidth={2.5}
            fill="url(#area-fill)"
            filter="url(#line-glow)"
            dot={false}
            activeDot={{ r: 5, fill: stroke, stroke: "#0f1218", strokeWidth: 2 }}
            animationDuration={1200}
            animationEasing="ease-out"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const CategoryExpenseDonut = ({
  items,
  currency,
}: {
  items: Array<{ label: string; value: number; color: string; icon?: string }>;
  currency: Currency;
}) => {
  const total = items.reduce((acc, item) => acc + item.value, 0);
  if (!items.length || total <= 0) {
    return <EmptyChartState message="Todavía no hay gastos categorizados en este período." />;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_240px] lg:items-center">
      <div className="relative h-64">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="92%"
              paddingAngle={items.length > 1 ? 3 : 0}
              cornerRadius={6}
              stroke="none"
              animationDuration={CHART.duration}
              animationEasing="ease-out"
            >
              {items.map((item) => (
                <Cell key={item.label} fill={item.color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip currency={currency} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] uppercase tracking-[0.16em] text-slate-500">Total</span>
          <CountUp
            value={total}
            format={(n) => fmtMoney(n, currency)}
            className="font-display text-lg font-semibold text-slate-50"
          />
        </div>
      </div>
      <div className="space-y-2.5">
        {items.map((item) => {
          const share = total > 0 ? item.value / total : 0;
          return (
            <div key={item.label}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-200">
                  {item.icon ? `${item.icon} ` : ""}
                  {item.label}
                </span>
                <span className="shrink-0 font-medium text-slate-100">{fmtMoney(item.value, currency)}</span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <ProgressBar
                  ratio={share}
                  className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-950 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6)]"
                  barClassName="h-full rounded-full"
                  color={item.color}
                />
                <span className="w-10 text-right text-[11px] text-slate-500">{(share * 100).toFixed(0)}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
