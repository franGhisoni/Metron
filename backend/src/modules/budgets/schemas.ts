import { z } from "zod";
import { Decimal } from "../../lib/decimal.js";

const splitQueryList = (value: unknown) => {
  if (Array.isArray(value)) return value.flatMap((item) => String(item).split(",")).filter(Boolean);
  if (typeof value === "string") return value.split(",").map((item) => item.trim()).filter(Boolean);
  return value;
};

export const BudgetsQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  groupIds: z.preprocess(splitQueryList, z.array(z.string().min(1)).max(1).optional()),
});

export const UpsertBudgetBody = z.object({
  categoryId: z.string().min(1),
  groupId: z.string().min(1).nullable().optional(),
  currency: z.enum(["ARS", "USD"]).default("ARS"),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v))
    .refine((v) => /^\d{1,18}(\.\d{1,6})?$/.test(v), { message: "invalid_decimal" })
    .refine((v) => new Decimal(v).gt(0), "must_be_positive"),
});

export const BudgetIdParam = z.object({ id: z.string().min(1) });
