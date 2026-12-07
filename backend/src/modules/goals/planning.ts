import type { SavingsGoal, GoalCheckIn } from "@prisma/client";
import { Decimal } from "../../lib/decimal.js";
import { argentinaCalendarDay } from "../../lib/dates.js";

export const monthKey = (date: Date) => date.toISOString().slice(0, 7);
export const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
export const monthAt = (index: number) => new Date(Date.UTC(Math.floor(index / 12), index % 12, 1)).toISOString().slice(0, 7);
export const monthlyRate = (annualPct: string) => new Decimal(1).plus(new Decimal(annualPct).div(100)).pow(new Decimal(1).div(12)).minus(1);
export const futureValue = (initial: string, contribution: string, annualPct: string, months: number) => {
  const r = monthlyRate(annualPct);
  const growth = r.plus(1).pow(months);
  const annuity = r.isZero() ? new Decimal(months) : growth.minus(1).div(r);
  return new Decimal(initial).mul(growth).plus(new Decimal(contribution).mul(annuity));
};
export const requiredContribution = (target: string, current: string, annualPct: string, months: number) => {
  if (months <= 0) return null;
  const r = monthlyRate(annualPct);
  const growth = r.plus(1).pow(months);
  const annuity = r.isZero() ? new Decimal(months) : growth.minus(1).div(r);
  return Decimal.max(0, new Decimal(target).minus(new Decimal(current).mul(growth)).div(annuity))
    .toDecimalPlaces(2, Decimal.ROUND_UP).toString();
};

export const plannedBalanceAt = (goal: SavingsGoal, month: string) => {
  const start = monthIndex(monthKey(argentinaCalendarDay(goal.planStartDate)));
  return futureValue(goal.initialAmount.toString(), goal.monthlyContribution.toString(), goal.annualReturnPct.toString(), Math.max(0, monthIndex(month) - start + 1)).toDecimalPlaces(2);
};

export const goalPlan = (goal: SavingsGoal & { checkIns: GoalCheckIn[] }, now = new Date()) => {
  const currentMonth = monthKey(argentinaCalendarDay(now));
  const currentIndex = monthIndex(currentMonth);
  const checkedThisMonth = goal.checkIns.some((c) => c.month === currentMonth);
  // A check-in represents this month's closing balance, even while the month is open.
  const firstIndex = Math.max(currentIndex + (checkedThisMonth ? 1 : 0), monthIndex(monthKey(argentinaCalendarDay(goal.planStartDate))));
  const target = new Decimal(goal.targetAmount.toString());
  const current = goal.currentAmount.toString();
  const contribution = goal.monthlyContribution.toString();
  const annual = goal.annualReturnPct.toString();
  let targetIndex: number | null = null;
  if (goal.targetDate) {
    targetIndex = monthIndex(monthKey(goal.targetDate));
    const lastDay = new Date(Date.UTC(goal.targetDate.getUTCFullYear(), goal.targetDate.getUTCMonth() + 1, 0));
    if (goal.targetDate.getUTCDate() < lastDay.getUTCDate()) targetIndex -= 1;
  }
  const months = targetIndex === null ? null : Math.max(0, targetIndex - firstIndex + 1);
  const remaining = Decimal.max(0, target.minus(current));
  let eta: string | null = remaining.isZero() ? currentMonth : null;
  const growthFactor = monthlyRate(annual).plus(1);
  if (!eta) {
    let balance = new Decimal(current);
    for (let m = 1; m <= 360; m++) {
      balance = balance.mul(growthFactor).plus(contribution);
      if (balance.toDecimalPlaces(2).gte(target)) { eta = monthAt(firstIndex + m - 1); break; }
    }
  }
  const horizon = Math.min(60, Math.max(12, months ?? (eta ? monthIndex(eta) - firstIndex + 1 : 12)));
  const projection = Array.from({ length: horizon }, (_, i) => ({
    month: monthAt(firstIndex + i),
    balance: futureValue(current, contribution, annual, i + 1).toFixed(2),
    withoutInterest: new Decimal(current).plus(new Decimal(contribution).mul(i + 1)).toFixed(2),
  }));
  const firstHistory = Math.min(monthIndex(monthKey(argentinaCalendarDay(goal.planStartDate))),
    ...goal.checkIns.map((c) => monthIndex(c.month)));
  const history = Array.from({ length: Math.max(0, currentIndex - Math.max(firstHistory, currentIndex - 11) + 1) }, (_, i) => {
    const month = monthAt(Math.max(firstHistory, currentIndex - 11) + i);
    const saved = goal.checkIns.find((c) => c.month === month);
    return {
      month,
      actual: saved?.balance.toString() ?? null,
      planned: saved?.plannedBalance.toString() ?? null,
      delta: saved ? new Decimal(saved.balance.toString()).minus(saved.plannedBalance.toString()).toFixed(2) : null,
      status: !saved ? "unrecorded" : month === currentMonth ? "in_progress" : saved.balance.gte(saved.plannedBalance) ? "met" : "behind",
    };
  });
  const expected = goal.checkIns.find((c) => c.month === currentMonth)?.plannedBalance.toString()
    ?? plannedBalanceAt(goal, currentMonth).toFixed(2);
  const projectedTarget = months === null ? null : futureValue(current, contribution, annual, months).toDecimalPlaces(2);
  return {
    remaining: remaining.toFixed(2),
    progressPct: target.gt(0) ? new Decimal(current).div(target).mul(100).toNumber() : 0,
    expectedThisMonth: expected,
    checkedThisMonth,
    monthsRemaining: months,
    requiredMonthly: months === null ? null : remaining.isZero() ? "0" : requiredContribution(goal.targetAmount.toString(), current, annual, months),
    projectedAtTarget: projectedTarget?.toFixed(2) ?? null,
    targetGap: projectedTarget ? Decimal.max(0, target.minus(projectedTarget)).toFixed(2) : null,
    status: remaining.isZero() ? "reached" : goal.status !== "active" ? goal.status : months === 0 ? "overdue" : projectedTarget ? projectedTarget.gte(target) ? "on_track" : "behind" : "no_date",
    estimatedMonth: eta,
    projection, history,
  };
};
