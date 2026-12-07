ALTER TABLE "SavingsGoal"
  ADD COLUMN "monthlyContribution" DECIMAL(65,30) NOT NULL DEFAULT 0,
  ADD COLUMN "annualReturnPct" DECIMAL(65,30) NOT NULL DEFAULT 0,
  ADD COLUMN "initialAmount" DECIMAL(65,30) NOT NULL DEFAULT 0,
  ADD COLUMN "planStartDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing balances become the starting point; no historical returns are invented.
UPDATE "SavingsGoal" SET "initialAmount" = "currentAmount";

ALTER TABLE "SavingsGoal" ADD CONSTRAINT "SavingsGoal_plan_values_check"
  CHECK ("monthlyContribution" >= 0 AND "annualReturnPct" > -100 AND "annualReturnPct" <= 1000);

CREATE TABLE "GoalCheckIn" (
  "id" TEXT NOT NULL,
  "goalId" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "balance" DECIMAL(65,30) NOT NULL,
  "plannedBalance" DECIMAL(65,30) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "GoalCheckIn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GoalCheckIn_balance_check" CHECK ("balance" >= 0),
  CONSTRAINT "GoalCheckIn_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "SavingsGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "GoalCheckIn_goalId_month_key" ON "GoalCheckIn"("goalId", "month");
