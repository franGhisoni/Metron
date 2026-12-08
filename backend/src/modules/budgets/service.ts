import type { Prisma, PrismaClient } from "@prisma/client";
import { Decimal } from "../../lib/decimal.js";
import { personalTransactionWhere } from "../groups/access.js";

type Dual = { ars: Decimal; usd: Decimal };
const zero = (): Dual => ({ ars: new Decimal(0), usd: new Decimal(0) });
const ser = (d: Dual) => ({ ars: d.ars.toString(), usd: d.usd.toString() });

/** Categories are per user, so spending is matched by name: "Súper " = "super". */
export const categoryKey = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

/** Personal scope = movements on personal accounts; a space = movements linked to it. */
export const scopeTransactionWhere = (
  userId: string,
  groupId: string | null
): Prisma.TransactionWhereInput =>
  groupId ? { groupLinks: { some: { groupId } } } : personalTransactionWhere(userId);

export const scopeBudgetWhere = (userId: string, groupId: string | null): Prisma.BudgetWhereInput =>
  groupId ? { groupId } : { userId, groupId: null };

const AVERAGE_MONTHS = 3;

export const getBudgetMonth = async (
  prisma: PrismaClient,
  userId: string,
  groupId: string | null,
  year: number,
  month: number,
  now = new Date()
) => {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const historyStart = new Date(Date.UTC(year, month - 1 - AVERAGE_MONTHS, 1));

  const [budgets, rows] = await Promise.all([
    prisma.budget.findMany({
      where: scopeBudgetWhere(userId, groupId),
      include: { category: { select: { id: true, name: true, color: true, icon: true } } },
    }),
    prisma.transaction.findMany({
      where: {
        ...scopeTransactionWhere(userId, groupId),
        type: "expense",
        categoryId: { not: null },
        transactionDate: { gte: historyStart, lt: end },
      },
      select: {
        amountArs: true,
        amountUsd: true,
        status: true,
        transactionDate: true,
        category: { select: { id: true, name: true, color: true, icon: true } },
      },
    }),
  ]);

  type Bucket = {
    category: { id: string; name: string; color: string; icon: string };
    spent: Dual;
    committed: Dual;
    history: Dual;
  };
  const byKey = new Map<string, Bucket>();
  for (const row of rows) {
    if (!row.category) continue;
    const key = categoryKey(row.category.name);
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = { category: row.category, spent: zero(), committed: zero(), history: zero() };
      byKey.set(key, bucket);
    }
    const ars = new Decimal(row.amountArs.toString());
    const usd = new Decimal(row.amountUsd.toString());
    const target =
      row.transactionDate < start ? bucket.history : row.status === "paid" ? bucket.spent : bucket.committed;
    target.ars = target.ars.plus(ars);
    target.usd = target.usd.plus(usd);
  }

  const average = (b: Bucket | undefined) =>
    b ? { ars: b.history.ars.div(AVERAGE_MONTHS), usd: b.history.usd.div(AVERAGE_MONTHS) } : zero();

  const budgetedKeys = new Set<string>();
  const items = budgets
    .map((budget) => {
      const key = categoryKey(budget.category.name);
      budgetedKeys.add(key);
      const bucket = byKey.get(key);
      return {
        id: budget.id,
        categoryId: budget.categoryId,
        categoryName: budget.category.name,
        color: budget.category.color,
        icon: budget.category.icon,
        amount: budget.amount.toString(),
        currency: budget.currency,
        spent: ser(bucket?.spent ?? zero()),
        committed: ser(bucket?.committed ?? zero()),
        average: ser(average(bucket)),
      };
    })
    .sort((a, b) => a.categoryName.localeCompare(b.categoryName, "es"));

  const unbudgeted = [...byKey.entries()]
    .filter(([key, bucket]) => !budgetedKeys.has(key) && (bucket.spent.ars.gt(0) || bucket.committed.ars.gt(0) || bucket.history.ars.gt(0)))
    .map(([, bucket]) => ({
      categoryId: bucket.category.id,
      categoryName: bucket.category.name,
      color: bucket.category.color,
      icon: bucket.category.icon,
      spent: ser(bucket.spent),
      committed: ser(bucket.committed),
      average: ser(average(bucket)),
    }))
    .sort((a, b) =>
      new Decimal(b.spent.ars).plus(b.average.ars).minus(new Decimal(a.spent.ars).plus(a.average.ars)).toNumber()
    );

  // Share of the month already gone, to compare spending against an even pace.
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const elapsed =
    now >= end ? 1 : now < start ? 0 : Math.min(1, (now.getUTCDate() - 1 + now.getUTCHours() / 24) / daysInMonth);

  return { year, month, monthElapsed: elapsed, items, unbudgeted };
};
