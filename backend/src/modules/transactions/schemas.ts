import { z } from "zod";
import Decimal from "decimal.js";

const DecimalString = z
  .union([z.string(), z.number()])
  .transform((v) => String(v))
  .refine((v) => /^-?\d+(\.\d+)?$/.test(v), { message: "invalid_decimal" });
const PositiveDecimalString = DecimalString.refine((v) => /^\d+(\.\d+)?$/.test(v) && new Decimal(v).gt(0), {
  message: "amount_must_be_positive",
});

export const TX_TYPES = ["income", "expense", "transfer"] as const;
export const TX_STATUSES = ["paid", "pending", "scheduled"] as const;
export const CURRENCIES = ["ARS", "USD"] as const;
export const RECURRING_RULES = ["weekly", "biweekly", "monthly", "yearly"] as const;
const GroupIds = z.array(z.string().min(1)).max(25);

const splitQueryList = (value: unknown) => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => String(item).split(","))
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return value;
};

const QueryStringList = z.preprocess(splitQueryList, z.array(z.string().min(1)).optional());
const QueryTxTypeList = z.preprocess(splitQueryList, z.array(z.enum(TX_TYPES)).optional());

export const CreateTransactionBody = z.object({
  accountId: z.string().min(1),
  destinationAccountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  groupIds: GroupIds.optional(),
  type: z.enum(TX_TYPES),
  amount: PositiveDecimalString,
  currency: z.enum(CURRENCIES),
  description: z.string().trim().max(500).optional(),
  paymentMethod: z.string().trim().max(80).optional(),
  transactionDate: z.string().datetime(),
  dueDate: z.string().datetime().optional(),
  status: z.enum(TX_STATUSES),
  isRecurring: z.boolean().default(false),
  recurringRule: z.enum(RECURRING_RULES).optional(),
  installmentTotal: z.number().int().positive().max(120).optional(),
  installmentCurrent: z.number().int().positive().max(120).optional(),
  // Optional: caller can override the exchange rate (e.g. historical import).
  // Otherwise we fetch the latest "blue" rate at creation time.
  exchangeRate: DecimalString.optional(),
}).superRefine((data, ctx) => {
  if (data.type === "transfer") {
    if (!data.destinationAccountId) {
      ctx.addIssue({ code: "custom", path: ["destinationAccountId"], message: "destination_required" });
    } else if (data.destinationAccountId === data.accountId) {
      ctx.addIssue({ code: "custom", path: ["destinationAccountId"], message: "same_account" });
    }
    if (data.status !== "paid" || data.isRecurring || data.categoryId || data.dueDate ||
        data.recurringRule || data.installmentTotal || data.installmentCurrent || data.paymentMethod) {
      ctx.addIssue({ code: "custom", path: ["type"], message: "invalid_transfer_options" });
    }
  } else if (data.destinationAccountId) {
    ctx.addIssue({ code: "custom", path: ["destinationAccountId"], message: "destination_only_for_transfer" });
  }
});
export type CreateTransactionBody = z.infer<typeof CreateTransactionBody>;

export const UpdateTransactionBody = z.object({
  accountId: z.string().min(1).optional(),
  categoryId: z.string().min(1).nullable().optional(),
  groupIds: GroupIds.optional(),
  type: z.enum(TX_TYPES).optional(),
  amount: PositiveDecimalString.optional(),
  currency: z.enum(CURRENCIES).optional(),
  description: z.string().trim().max(500).optional(),
  paymentMethod: z.string().trim().max(80).optional(),
  transactionDate: z.string().datetime().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(TX_STATUSES).optional(),
  isRecurring: z.boolean().optional(),
  recurringRule: z.enum(RECURRING_RULES).nullable().optional(),
  installmentTotal: z.number().int().positive().max(120).nullable().optional(),
  installmentCurrent: z.number().int().positive().max(120).nullable().optional(),
  exchangeRate: DecimalString.optional(),
});
export type UpdateTransactionBody = z.infer<typeof UpdateTransactionBody>;

export const TxIdParam = z.object({ id: z.string().min(1) });

export const ListTransactionsQuery = z.object({
  search: z.string().trim().max(120).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  accountId: z.string().optional(),
  categoryId: z.string().optional(),
  categoryIds: QueryStringList,
  groupIds: QueryStringList,
  type: z.enum(TX_TYPES).optional(),
  types: QueryTxTypeList,
  status: z.enum(TX_STATUSES).optional(),
  limit: z.coerce.number().int().positive().max(1000).default(50),
  cursor: z.string().optional(), // last tx id from previous page
});
export type ListTransactionsQuery = z.infer<typeof ListTransactionsQuery>;

export const SummaryQuery = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  groupIds: QueryStringList,
});

export const CalendarQuery = z.object({
  from: z.string().datetime(),
  to: z.string().datetime(),
  groupIds: QueryStringList,
});

export const CashflowForecastQuery = z.object({
  days: z.coerce.number().int().positive().max(365).default(30),
  groupIds: QueryStringList,
});
