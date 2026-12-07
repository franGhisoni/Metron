import { z } from "zod";
import { Decimal } from "../../lib/decimal.js";

export const CURRENCIES = ["ARS", "USD"] as const;
export const GOAL_STATUSES = ["wishlist", "active", "completed", "paused"] as const;

const DecimalString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^\d{1,18}(\.\d{1,6})?$/.test(v), { message: "invalid_decimal" });

const PositiveAmount = DecimalString.refine((v) => new Decimal(v).gt(0), "must_be_positive");
const AnnualReturn = z.union([z.string(), z.number()]).transform(String)
  .refine((v) => /^-?\d{1,4}(\.\d{1,4})?$/.test(v) && new Decimal(v).gt(-100) && new Decimal(v).lte(1000), "invalid_annual_return");

const NullableDateString = z
  .string()
  .datetime()
  .nullable()
  .optional();

export const CreateGoalBody = z.object({
  name: z.string().trim().min(1).max(100),
  targetAmount: PositiveAmount,
  currency: z.enum(CURRENCIES),
  targetDate: NullableDateString,
  currentAmount: DecimalString.default("0"),
  monthlyContribution: DecimalString.default("0"),
  annualReturnPct: AnnualReturn.default("0"),
  status: z.enum(GOAL_STATUSES).default("wishlist"),
});
export type CreateGoalBody = z.infer<typeof CreateGoalBody>;

export const UpdateGoalBody = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  targetAmount: PositiveAmount.optional(),
  currency: z.enum(CURRENCIES).optional(),
  targetDate: NullableDateString,
  currentAmount: DecimalString.optional(),
  monthlyContribution: DecimalString.optional(),
  annualReturnPct: AnnualReturn.optional(),
  status: z.enum(GOAL_STATUSES).optional(),
});
export type UpdateGoalBody = z.infer<typeof UpdateGoalBody>;

export const GoalIdParam = z.object({ id: z.string().min(1) });
export const GoalCheckInBody = z.object({ balance: DecimalString });
