import type { SavingsGoal, GoalCheckIn } from "@prisma/client";
import { serializeDecimal } from "../../lib/decimal.js";
import { goalPlan } from "./planning.js";

export const serializeGoal = (goal: SavingsGoal & { checkIns: GoalCheckIn[] }) => ({
  id: goal.id,
  name: goal.name,
  targetAmount: serializeDecimal(goal.targetAmount)!,
  currency: goal.currency,
  targetDate: goal.targetDate ? goal.targetDate.toISOString() : null,
  currentAmount: serializeDecimal(goal.currentAmount)!,
  monthlyContribution: goal.monthlyContribution.toString(),
  annualReturnPct: goal.annualReturnPct.toString(),
  initialAmount: goal.initialAmount.toString(),
  planStartDate: goal.planStartDate.toISOString(),
  plan: goalPlan(goal),
  status: goal.status,
  createdAt: goal.createdAt.toISOString(),
  updatedAt: goal.updatedAt.toISOString(),
});
