import type { FastifyInstance } from "fastify";
import type { Account, Prisma, SpaceIntegration } from "@prisma/client";
import { Decimal, toPrismaDecimal } from "../../lib/decimal.js";
import { getCurrentRate } from "../rates/service.js";
import { computeDualAmounts } from "../transactions/service.js";
import { applyBalanceDelta, getBalanceDelta } from "../transactions/balance.js";
import { decryptSecret } from "./crypto.js";
import {
  PEPPER_ACCOUNT_TYPE,
  fetchPepperExport,
  toMetronCurrency,
  type PepperAccount,
} from "./pepper.js";

export type IntegrationSettings = {
  /** Pepper account id -> Metron account id (an account of the space). */
  accountMap?: Record<string, string>;
  /** Where cobros without a Pepper account land. */
  fallbackAccountId?: string;
  incomeCategoryId?: string;
  costCategoryId?: string;
  /** External ids the user deleted on purpose (skipped cost months). */
  skipped?: string[];
  /** Months of monthly costs to project, counting the current one. */
  costMonths?: number;
};

export type SyncResult = {
  payments: { paid: number; pending: number };
  costs: { scheduled: number; oneTimeIgnored: number; inactiveIgnored: number };
  created: number;
  updated: number;
  deleted: number;
  skippedCurrency: number;
  accounts: Array<{
    pepperId: string;
    name: string;
    currency: string;
    metronAccountId: string | null;
  }>;
};

export const readSettings = (integration: Pick<SpaceIntegration, "settings">): IntegrationSettings =>
  (integration.settings && typeof integration.settings === "object" ? integration.settings : {}) as IntegrationSettings;

type Kind = "income" | "expense";
type Status = "paid" | "pending" | "scheduled";

type Desired = {
  externalId: string;
  type: Kind;
  status: Status;
  account: Account;
  currency: "ARS" | "USD";
  amount: string;
  /** Rate Pepper used for this movement; null means use Metron's rate for the date. */
  pepperRate: string | null;
  date: Date;
  description: string;
  categoryId: string;
};

export const externalKey = {
  payment: (id: string) => `pepper:pay:${id}`,
  cost: (id: string, month: string) => `pepper:cost:${id}:${month}`,
};

const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

const running = new Set<string>();

export const syncIntegration = async (app: FastifyInstance, integrationId: string): Promise<SyncResult> => {
  if (running.has(integrationId)) throw new Error("integration_sync_in_progress");
  running.add(integrationId);
  try {
    const result = await runSync(app, integrationId);
    await app.prisma.spaceIntegration.update({
      where: { id: integrationId },
      data: { lastSyncAt: new Date(), lastError: null, lastResult: result as unknown as Prisma.InputJsonValue },
    });
    return result;
  } catch (err) {
    const code = err instanceof Error ? err.message : "integration_sync_failed";
    await app.prisma.spaceIntegration
      .update({ where: { id: integrationId }, data: { lastError: code } })
      .catch(() => undefined);
    throw err;
  } finally {
    running.delete(integrationId);
  }
};

const runSync = async (app: FastifyInstance, integrationId: string): Promise<SyncResult> => {
  const db = app.prisma;
  const integration = await db.spaceIntegration.findUniqueOrThrow({ where: { id: integrationId } });
  const settings = readSettings(integration);
  const ownerId = integration.createdById;
  const groupId = integration.groupId;

  const data = await fetchPepperExport(integration.baseUrl, decryptSecret(integration.tokenCipher));

  // --- Categories (owned by whoever connected Pepper) ---------------------
  const ensureCategory = async (
    currentId: string | undefined,
    name: string,
    type: Kind,
    icon: string,
    color: string
  ) => {
    if (currentId) {
      const found = await db.category.findFirst({ where: { id: currentId, userId: ownerId } });
      if (found) return found.id;
    }
    const byName = await db.category.findFirst({ where: { userId: ownerId, name, type } });
    if (byName) return byName.id;
    return (await db.category.create({ data: { userId: ownerId, name, type, icon, color } })).id;
  };
  settings.incomeCategoryId = await ensureCategory(settings.incomeCategoryId, "Cobros Pepper", "income", "💼", "#22c55e");
  settings.costCategoryId = await ensureCategory(settings.costCategoryId, "Costos Pepper", "expense", "🧾", "#f97316");

  // --- Accounts: Pepper accounts mirror into shared accounts of the space --
  const spaceAccounts = new Map(
    (await db.account.findMany({ where: { groupId } })).map((a) => [a.id, a] as const)
  );
  const pepperAccounts = new Map(data.accounts.map((a) => [a.id, a] as const));
  const accountMap: Record<string, string> = { ...(settings.accountMap ?? {}) };

  const createSpaceAccount = async (name: string, currency: "ARS" | "USD", type: Account["type"]) => {
    const created = await db.account.create({
      data: { userId: ownerId, groupId, name, currency, type, balance: 0 },
    });
    spaceAccounts.set(created.id, created);
    return created;
  };

  const mirrorOf = async (pepper: PepperAccount) => {
    const mapped = accountMap[pepper.id];
    if (mapped && spaceAccounts.has(mapped)) return spaceAccounts.get(mapped)!;
    const currency = toMetronCurrency(pepper.currency);
    if (!currency) return null;
    const created = await createSpaceAccount(pepper.name, currency, PEPPER_ACCOUNT_TYPE[pepper.kind] ?? "other");
    accountMap[pepper.id] = created.id;
    return created;
  };

  const fallbackAccount = async () => {
    const current = settings.fallbackAccountId && spaceAccounts.get(settings.fallbackAccountId);
    if (current) return current;
    const created = await createSpaceAccount("Cobros sin cuenta (Pepper)", "USD", "other");
    settings.fallbackAccountId = created.id;
    return created;
  };

  const accountForPayment = async (pepperAccountId: string | null) => {
    const pepper = pepperAccountId ? pepperAccounts.get(pepperAccountId) : undefined;
    return (pepper && (await mirrorOf(pepper))) || (await fallbackAccount());
  };

  /** Costs go to a mapped Pepper account in their currency, else the fallback. */
  const accountForCost = async (currency: "ARS" | "USD") => {
    for (const metronId of Object.values(accountMap)) {
      const account = spaceAccounts.get(metronId);
      if (account?.currency === currency) return account;
    }
    return fallbackAccount();
  };

  // --- Desired state ------------------------------------------------------
  const skipped = new Set(settings.skipped ?? []);
  const desired = new Map<string, Desired>();
  const result: SyncResult = {
    payments: { paid: 0, pending: 0 },
    costs: { scheduled: 0, oneTimeIgnored: 0, inactiveIgnored: 0 },
    created: 0,
    updated: 0,
    deleted: 0,
    skippedCurrency: 0,
    accounts: [],
  };

  for (const p of data.payments) {
    const currency = toMetronCurrency(p.currency);
    if (!currency) {
      result.skippedCurrency++;
      continue;
    }
    const externalId = externalKey.payment(p.id);
    if (skipped.has(externalId)) continue;
    const paid = p.status === "paid" && p.paidAt;
    result.payments[paid ? "paid" : "pending"]++;
    desired.set(externalId, {
      externalId,
      type: "income",
      status: paid ? "paid" : "pending",
      account: await accountForPayment(p.accountId),
      currency,
      amount: p.amount,
      pepperRate: p.fxRate && new Decimal(p.fxRate).gt(0) ? p.fxRate : null,
      date: new Date(paid ? p.paidAt! : p.dueDate),
      description: `${p.project.name} — ${p.concept}`,
      categoryId: settings.incomeCategoryId,
    });
  }

  const now = new Date();
  const months = Math.min(Math.max(settings.costMonths ?? 3, 1), 12);
  for (const c of data.costs) {
    if (c.recurrence !== "MONTHLY") {
      result.costs.oneTimeIgnored++;
      continue;
    }
    if (!c.active) {
      result.costs.inactiveIgnored++;
      continue;
    }
    const currency = toMetronCurrency(c.currency);
    if (!currency) {
      result.skippedCurrency++;
      continue;
    }
    for (let i = 0; i < months; i++) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1, 12));
      const externalId = externalKey.cost(c.id, monthKey(date));
      if (skipped.has(externalId)) continue;
      result.costs.scheduled++;
      desired.set(externalId, {
        externalId,
        type: "expense",
        status: "scheduled",
        account: await accountForCost(currency),
        currency,
        amount: c.amount,
        pepperRate: null,
        date,
        description: `${c.name} — ${c.source.name}`,
        categoryId: settings.costCategoryId,
      });
    }
  }

  // --- Reconcile ----------------------------------------------------------
  const rateCache = new Map<string, string>();
  const rateAt = async (date: Date) => {
    const day = date.toISOString().slice(0, 10);
    const cached = rateCache.get(day);
    if (cached) return cached;
    const row =
      date < now
        ? await db.exchangeRate.findFirst({
            where: { rateType: "blue", date: { lte: date } },
            orderBy: { date: "desc" },
          })
        : null;
    const rate = row ? row.rate.toString() : await getCurrentRate(db, app.redis, "blue");
    rateCache.set(day, rate);
    return rate;
  };

  const existingRows = await db.transaction.findMany({
    where: { integrationId },
    include: { account: { select: { id: true, currency: true, type: true } } },
  });
  const existingById = new Map(existingRows.map((row) => [row.externalId ?? row.id, row] as const));

  const deltaOf = (
    row: { type: Kind | "transfer"; status: Status; amountArs: string; amountUsd: string },
    account: { id: string; currency: string; type: string }
  ) =>
    getBalanceDelta(row, { id: account.id, currency: account.currency as "ARS" | "USD", type: account.type });

  for (const want of desired.values()) {
    const row = existingById.get(want.externalId);
    if (row?.externalDetached) continue;

    const amountInRow = row ? (row.currency === "ARS" ? row.amountArs : row.amountUsd).toString() : null;
    const sameMoney = row && row.currency === want.currency && new Decimal(amountInRow!).eq(want.amount);
    // Paid movements use the rate of their day; expectations use today's. A row keeps
    // its rate across syncs while nothing about its money or status changes.
    const rate =
      want.pepperRate ??
      (sameMoney && row!.status === want.status
        ? row!.exchangeRate.toString()
        : await rateAt(want.status === "paid" ? want.date : now));
    const dual = computeDualAmounts(want.amount, want.currency, rate);
    const nextDelta = deltaOf({ type: want.type, status: want.status, ...dual }, want.account);

    if (!row) {
      await db.$transaction(async (tx) => {
        await tx.transaction.create({
          data: {
            userId: ownerId,
            accountId: want.account.id,
            categoryId: want.categoryId,
            type: want.type,
            status: want.status,
            currency: want.currency,
            amountArs: toPrismaDecimal(dual.amountArs),
            amountUsd: toPrismaDecimal(dual.amountUsd),
            exchangeRate: toPrismaDecimal(rate),
            description: want.description,
            transactionDate: want.date,
            integrationId,
            externalId: want.externalId,
            groupLinks: { create: [{ groupId }] },
          },
        });
        await applyBalanceDelta(tx, want.account.id, nextDelta);
      });
      result.created++;
      continue;
    }

    const changed =
      row.accountId !== want.account.id ||
      row.type !== want.type ||
      row.status !== want.status ||
      !sameMoney ||
      !row.exchangeRate.eq(rate) ||
      row.transactionDate.getTime() !== want.date.getTime() ||
      row.description !== want.description;
    if (!changed) continue;

    const previousDelta = deltaOf(
      {
        type: row.type,
        status: row.status,
        amountArs: row.amountArs.toString(),
        amountUsd: row.amountUsd.toString(),
      },
      row.account
    );
    await db.$transaction(async (tx) => {
      await applyBalanceDelta(tx, row.accountId, previousDelta?.negated() ?? null);
      await tx.transaction.update({
        where: { id: row.id },
        data: {
          accountId: want.account.id,
          type: want.type,
          status: want.status,
          currency: want.currency,
          amountArs: toPrismaDecimal(dual.amountArs),
          amountUsd: toPrismaDecimal(dual.amountUsd),
          exchangeRate: toPrismaDecimal(rate),
          description: want.description,
          transactionDate: want.date,
        },
      });
      await applyBalanceDelta(tx, want.account.id, nextDelta);
    });
    result.updated++;
  }

  // Gone from Pepper (deleted cobro, lapsed cost month): remove what Metron still manages.
  for (const row of existingRows) {
    if (row.externalDetached || (row.externalId && desired.has(row.externalId))) continue;
    const delta = deltaOf(
      {
        type: row.type,
        status: row.status,
        amountArs: row.amountArs.toString(),
        amountUsd: row.amountUsd.toString(),
      },
      row.account
    );
    await db.$transaction(async (tx) => {
      await tx.transaction.delete({ where: { id: row.id } });
      await applyBalanceDelta(tx, row.accountId, delta?.negated() ?? null);
    });
    result.deleted++;
  }

  result.accounts = data.accounts.map((a) => {
    const mapped = accountMap[a.id];
    return {
      pepperId: a.id,
      name: a.name,
      currency: a.currency,
      metronAccountId: mapped && spaceAccounts.has(mapped) ? mapped : null,
    };
  });

  settings.accountMap = accountMap;
  await db.spaceIntegration.update({
    where: { id: integrationId },
    data: { settings: settings as Prisma.InputJsonValue },
  });
  return result;
};

/** Marks a cost expectation the user deleted so later syncs do not recreate it. */
export const rememberSkipped = async (app: FastifyInstance, integrationId: string, externalId: string) => {
  const integration = await app.prisma.spaceIntegration.findUnique({ where: { id: integrationId } });
  if (!integration) return;
  const settings = readSettings(integration);
  const skipped = new Set(settings.skipped ?? []);
  skipped.add(externalId);
  // Old months can never come back: keep the list short.
  const current = monthKey(new Date());
  settings.skipped = [...skipped].filter((id) => {
    const month = id.split(":")[3];
    return !month || month >= current;
  });
  await app.prisma.spaceIntegration.update({
    where: { id: integrationId },
    data: { settings: settings as Prisma.InputJsonValue },
  });
};

export { isReadOnlyExternal } from "../transactions/service.js";
