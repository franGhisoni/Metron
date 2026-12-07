import assert from "node:assert/strict";
import test from "node:test";
import { Prisma } from "@prisma/client";
import { futureValue, requiredContribution, goalPlan, plannedBalanceAt } from "../dist/modules/goals/planning.js";
import { summarizeFinances } from "../dist/modules/goals/finances.js";
import { CreateGoalBody, GoalCheckInBody } from "../dist/modules/goals/schemas.js";

const decimal = (value) => new Prisma.Decimal(value);
const goal = (patch = {}) => ({
  id: "goal", userId: "user", name: "Viaje", currency: "USD", targetAmount: decimal(1200),
  currentAmount: decimal(0), initialAmount: decimal(0), monthlyContribution: decimal(100), annualReturnPct: decimal(0),
  targetDate: new Date("2026-12-31T12:00:00Z"), planStartDate: new Date("2026-01-01T12:00:00Z"),
  createdAt: new Date("2026-01-01T12:00:00Z"), updatedAt: new Date("2026-01-01T12:00:00Z"), status: "active", checkIns: [], ...patch,
});

test("zero interest is exact and monthly contributions arrive at month end", () => {
  assert.equal(futureValue("1000", "100", "0", 12).toFixed(2), "2200.00");
  assert.equal(futureValue("1000", "100", "12.6825030131969720661201", 1).toFixed(2), "1110.00");
  assert.equal(requiredContribution("2200", "1000", "0", 12), "100");
  assert.equal(requiredContribution("1000", "0", "0", 3), "333.34");
  assert.equal(requiredContribution("1000", "0", "0", 0), null);
});

test("TEA compounds to the annual yield and required contribution reaches the target", () => {
  assert.equal(futureValue("1000", "0", "10", 12).toFixed(2), "1100.00");
  const payment = requiredContribution("10000", "1000", "8", 24);
  assert.ok(futureValue("1000", payment, "8", 24).gte(10000));
  assert.equal(futureValue("1000", "0", "-20", 12).toFixed(2), "800.00");
  assert.equal(requiredContribution("100", "1000", "8", 12), "0");
});

test("projection counts calendar closes, including leap years and mid-month deadlines", () => {
  const now = new Date("2026-01-10T12:00:00Z");
  const plan = goalPlan(goal(), now);
  assert.equal(plan.monthsRemaining, 12);
  assert.equal(plan.requiredMonthly, "100");
  assert.equal(plan.status, "on_track");
  assert.equal(plan.estimatedMonth, "2026-12");
  assert.equal(goalPlan(goal({ targetDate: new Date("2026-02-15T12:00:00Z") }), now).monthsRemaining, 1);
  assert.equal(goalPlan(goal({ targetDate: new Date("2028-02-29T12:00:00Z") }), new Date("2028-02-10T12:00:00Z")).monthsRemaining, 1);
  assert.equal(goalPlan(goal({ targetDate: new Date("2025-12-31T12:00:00Z") }), now).status, "overdue");
});

test("reached, no-date, no-progress and negative-return scenarios are explicit", () => {
  const now = new Date("2026-01-10T12:00:00Z");
  assert.equal(goalPlan(goal({ currentAmount: decimal(1200) }), now).status, "reached");
  assert.equal(goalPlan(goal({ targetDate: null }), now).status, "no_date");
  assert.equal(goalPlan(goal({ monthlyContribution: decimal(0) }), now).estimatedMonth, null);
  assert.equal(goalPlan(goal({ currentAmount: decimal(100), monthlyContribution: decimal(0), annualReturnPct: decimal(-10) }), now).estimatedMonth, null);
  assert.equal(goalPlan(goal({ status: "paused" }), now).status, "paused");
});

test("actual history is separate from projections and current-month records remain provisional", () => {
  const saved = (month, balance, plannedBalance) => ({ month, balance: decimal(balance), plannedBalance: decimal(plannedBalance) });
  const item = goal({ currentAmount: decimal(250), checkIns: [saved("2026-01", 110, 100), saved("2026-02", 150, 200), saved("2026-04", 250, 400)] });
  const plan = goalPlan(item, new Date("2026-04-20T12:00:00Z"));
  assert.deepEqual(plan.history.map((r) => r.status), ["met", "behind", "unrecorded", "in_progress"]);
  assert.equal(plan.history[2].actual, null);
  assert.equal(plan.expectedThisMonth, "400");
  assert.equal(plan.projection[0].month, "2026-05");
  assert.equal(plan.projection[0].balance, "350.00");
  assert.equal(plannedBalanceAt(item, "2026-05").toString(), "500");
});

test("Argentina month boundary does not prematurely close the current month", () => {
  const plan = goalPlan(goal(), new Date("2026-02-01T01:00:00Z"));
  assert.equal(plan.projection[0].month, "2026-01");
  assert.equal(plan.history.at(-1).month, "2026-01");
});

test("income averages include zero-activity gaps, exclude transfers and unpaid/current months", () => {
  const tx = (month, type, amount, status = "paid") => ({ transactionDate: new Date(`${month}-15T12:00:00Z`), type, status, amountArs: decimal(amount), amountUsd: decimal(amount / 1000) });
  const rows = [tx("2026-07", "income", 3000), tx("2026-07", "expense", 600),
    tx("2026-09", "income", 6000), tx("2026-09", "expense", 1200),
    tx("2026-09", "transfer", 999999), tx("2026-09", "income", 999999, "pending"), tx("2026-10", "income", 999999)];
  const data = summarizeFinances(rows, new Date("2026-07-15T12:00:00Z"), new Date("2026-10-17T12:00:00Z"));
  assert.equal(data.months, 3);
  assert.equal(data.averageIncome.ars, "3000.00");
  assert.equal(data.averageExpense.ars, "600.00");
  assert.equal(data.capacity.ars, "2400.00");
  assert.equal(data.items[1].income.ars, "0.00");
  assert.equal(data.to, "2026-09");
});

test("insufficient data and deficits cannot create imaginary savings capacity", () => {
  const now = new Date("2026-10-17T12:00:00Z");
  assert.equal(summarizeFinances([], null, now).months, 0);
  assert.equal(summarizeFinances([], new Date("2026-10-01T12:00:00Z"), now).months, 0);
  const data = summarizeFinances([{ type: "expense", status: "paid", transactionDate: new Date("2026-09-15T12:00:00Z"), amountArs: decimal(100), amountUsd: decimal(1) }], new Date("2026-09-01T12:00:00Z"), now);
  assert.equal(data.capacity.ars, "0.00");
  assert.equal(data.averageNet.ars, "-100.00");
  assert.equal(data.confidence, "limited");
});

test("input validation rejects zero targets, invalid rates and negative actual balances", () => {
  const body = { name: "Meta", currency: "USD", targetAmount: "100" };
  for (const patch of [{ targetAmount: "0" }, { annualReturnPct: "-100" }, { annualReturnPct: "1001" }, { monthlyContribution: "-1" }]) {
    assert.equal(CreateGoalBody.safeParse({ ...body, ...patch }).success, false);
  }
  assert.equal(GoalCheckInBody.safeParse({ balance: "-1" }).success, false);
  assert.equal(GoalCheckInBody.safeParse({ balance: "0" }).success, true);
});
