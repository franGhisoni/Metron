import type { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import { Decimal } from "../../lib/decimal.js";
import { argentinaCalendarDay } from "../../lib/dates.js";
import { monthAt, monthIndex, monthKey } from "./planning.js";
import { getCurrentRate } from "../rates/service.js";
import { personalTransactionWhere } from "../groups/access.js";

type PaidTransaction = { type: string; status: string; transactionDate: Date; amountArs: { toString(): string }; amountUsd: { toString(): string } };

// Closed months only; include zero-activity gaps after the first observed month.
export const summarizeFinances = (rows: PaidTransaction[], firstDate: Date | null, now = new Date()) => {
  const current = monthIndex(monthKey(argentinaCalendarDay(now)));
  const first = firstDate ? Math.max(current - 6, monthIndex(monthKey(firstDate))) : current;
  const months = Math.max(0, current - first);
  const items = Array.from({ length: months }, (_, i) => ({
    month: monthAt(first + i), income: { ars: new Decimal(0), usd: new Decimal(0) }, expense: { ars: new Decimal(0), usd: new Decimal(0) },
  }));
  for (const row of rows) {
    if (row.status !== "paid" || (row.type !== "income" && row.type !== "expense")) continue;
    const bucket = items.find((item) => item.month === monthKey(row.transactionDate));
    if (!bucket) continue;
    const amounts = row.type === "income" ? bucket.income : bucket.expense;
    amounts.ars = amounts.ars.plus(row.amountArs.toString());
    amounts.usd = amounts.usd.plus(row.amountUsd.toString());
  }
  const averageIncome = { ars: "0", usd: "0" };
  const averageExpense = { ars: "0", usd: "0" };
  const averageNet = { ars: "0", usd: "0" };
  const capacity = { ars: "0", usd: "0" };
  for (const currency of ["ars", "usd"] as const) {
    const income = items.reduce((sum, item) => sum.plus(item.income[currency]), new Decimal(0)).div(months || 1);
    const expense = items.reduce((sum, item) => sum.plus(item.expense[currency]), new Decimal(0)).div(months || 1);
    averageIncome[currency] = income.toFixed(2);
    averageExpense[currency] = expense.toFixed(2);
    averageNet[currency] = income.minus(expense).toFixed(2);
    capacity[currency] = Decimal.max(0, income.minus(expense)).toFixed(2);
  }
  return { months, from: items[0]?.month ?? null, to: items.at(-1)?.month ?? null,
    confidence: months >= 3 ? "established" as const : "limited" as const,
    averageIncome, averageExpense, averageNet, capacity,
    items: items.map((item) => ({ month: item.month,
      income: { ars: item.income.ars.toFixed(2), usd: item.income.usd.toFixed(2) },
      expense: { ars: item.expense.ars.toFixed(2), usd: item.expense.usd.toFixed(2) },
      net: { ars: item.income.ars.minus(item.expense.ars).toFixed(2), usd: item.income.usd.minus(item.expense.usd).toFixed(2) },
    })),
  };
};

export const getGoalFinances = async (prisma: PrismaClient, redis: Redis, userId: string) => {
  const now = new Date();
  const current = monthIndex(monthKey(argentinaCalendarDay(now)));
  const start = new Date(`${monthAt(current - 6)}-01T00:00:00Z`);
  const end = new Date(`${monthAt(current)}-01T00:00:00Z`);
  const [rows, first, goals] = await Promise.all([
    prisma.transaction.findMany({ where: { ...personalTransactionWhere(userId), status: "paid", type: { in: ["income", "expense"] }, transactionDate: { gte: start, lt: end } },
      select: { type: true, status: true, transactionDate: true, amountArs: true, amountUsd: true } }),
    prisma.transaction.findFirst({ where: { ...personalTransactionWhere(userId), status: "paid", type: { in: ["income", "expense"] }, transactionDate: { lt: end } }, orderBy: { transactionDate: "asc" }, select: { transactionDate: true } }),
    prisma.savingsGoal.findMany({ where: { userId, status: "active" }, select: { currency: true, monthlyContribution: true } }),
  ]);
  const finances = summarizeFinances(rows, first?.transactionDate ?? null, now);
  let rate: Decimal | null = null;
  try {
    const candidate = new Decimal(await getCurrentRate(prisma, redis, "blue"));
    if (candidate.isFinite() && candidate.gt(0)) rate = candidate;
  } catch { /* Keep income history available when conversion is unavailable. */ }
  const ars = goals.filter((g) => g.currency === "ARS").reduce((sum, g) => sum.plus(g.monthlyContribution.toString()), new Decimal(0));
  const usd = goals.filter((g) => g.currency === "USD").reduce((sum, g) => sum.plus(g.monthlyContribution.toString()), new Decimal(0));
  const committed = {
    ars: rate ? ars.plus(usd.mul(rate)).toFixed(2) : usd.isZero() ? ars.toFixed(2) : null,
    usd: rate ? usd.plus(ars.div(rate)).toFixed(2) : ars.isZero() ? usd.toFixed(2) : null,
  };
  return { ...finances, committed, conversionRate: rate?.toString() ?? null, activeGoalCount: goals.length };
};
