import type { FastifyPluginAsync } from "fastify";
import { Prisma } from "@prisma/client";
import {
  CalendarQuery,
  CashflowForecastQuery,
  CreateTransactionBody,
  ListTransactionsQuery,
  SummaryQuery,
  TxIdParam,
  UpdateTransactionBody,
} from "./schemas.js";
import { applyBalanceDelta, getBalanceDelta } from "./balance.js";
import { computeDualAmounts, isReadOnlyExternal, serializeTransaction } from "./service.js";
import { rememberSkipped } from "../integrations/sync.js";
import { advanceRecurringDate } from "./recurringJob.js";
import { getCurrentRate } from "../rates/service.js";
import { assertAccountWritable } from "../accounts/service.js";
import {
  accessibleGroupWhere,
  allGroupsAtLeast,
  canModifyTransaction,
  personalAccountWhere,
  personalTransactionWhere,
  withAccountSpace,
} from "../groups/access.js";
import { Decimal, toPrismaDecimal } from "../../lib/decimal.js";
import { creditCardCycle } from "../accounts/creditCard.js";
import { startOfUtcDay } from "../../lib/dates.js";

const transactionRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  app.get("/", async (req) => {
    const q = ListTransactionsQuery.parse(req.query);
    const requestedGroupIds = dedupeIds(q.groupIds);
    if (requestedGroupIds.length) {
      const groups = await app.prisma.transactionGroup.findMany({
        where: {
          AND: [accessibleGroupWhere(req.userId), { id: { in: requestedGroupIds } }],
        },
        select: { id: true },
      });
      if (groups.length !== requestedGroupIds.length) {
        return { items: [], nextCursor: null };
      }
    }

    const where: Prisma.TransactionWhereInput = {
      ...(q.search ? { description: { contains: q.search, mode: "insensitive" } } : {}),
      ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
      ...(q.accountId ? { accountId: q.accountId } : {}),
      ...(q.categoryIds?.length
        ? { categoryId: { in: q.categoryIds } }
        : q.categoryId
          ? { categoryId: q.categoryId }
          : {}),
      ...(q.types?.length ? { type: { in: q.types } } : q.type ? { type: q.type } : {}),
      ...(requestedGroupIds.length
        ? {
            groupLinks: {
              some: {
                groupId: {
                  in: requestedGroupIds,
                },
              },
            },
          }
        : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to
        ? {
            transactionDate: {
              ...(q.from ? { gte: new Date(q.from) } : {}),
              ...(q.to ? { lte: new Date(q.to) } : {}),
            },
          }
        : {}),
    };

    const rows = await app.prisma.transaction.findMany({
      where,
      include: {
        groupLinks: {
          select: {
            groupId: true,
          },
        },
      },
      orderBy: [{ transactionDate: "desc" }, { id: "desc" }],
      take: q.limit + 1,
      ...(q.cursor ? { skip: 1, cursor: { id: q.cursor } } : {}),
    });

    const hasMore = rows.length > q.limit;
    const page = hasMore ? rows.slice(0, q.limit) : rows;
    return {
      items: page.map(serializeTransaction),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    };
  });

  app.post("/", async (req, reply) => {
    const body = CreateTransactionBody.parse(req.body);
    const groupIds = dedupeIds(body.groupIds);

    const account = await assertAccountWritable(app.prisma, body.accountId, req.userId);
    if (!account) return reply.code(404).send({ error: "account_not_found" });

    if (body.categoryId) {
      const cat = await app.prisma.category.findFirst({
        where: { id: body.categoryId, userId: req.userId },
      });
      if (!cat) return reply.code(404).send({ error: "category_not_found" });
    }

    // Tagging a movement into a space changes its numbers: viewers cannot.
    if (groupIds.length && !(await allGroupsAtLeast(app.prisma, groupIds, req.userId, "editor"))) {
      return reply.code(404).send({ error: "group_not_found" });
    }

    const rate = body.exchangeRate ?? (await getCurrentRate(app.prisma, app.redis, "blue"));
    const { amountArs, amountUsd } = computeDualAmounts(body.amount, body.currency, rate);

    if (body.type === "transfer") {
      const destination = await assertAccountWritable(
        app.prisma,
        body.destinationAccountId!,
        req.userId
      );
      if (!destination) return reply.code(404).send({ error: "destination_not_found" });
      if (account.type === "credit_card" || destination.type === "credit_card") {
        return reply.code(400).send({ error: "use_card_payment_for_credit_cards" });
      }

      const transferDate = new Date(body.transactionDate);
      const transferAmounts = {
        amountArs: toPrismaDecimal(amountArs),
        amountUsd: toPrismaDecimal(amountUsd),
        exchangeRate: toPrismaDecimal(rate),
        currency: body.currency,
        transactionDate: transferDate,
        dueDate: null,
        status: "paid" as const,
        isRecurring: false,
        recurringRule: null,
      };

      const created = await app.prisma.$transaction(async (tx) => {
        const outgoing = await tx.transaction.create({
          data: {
            ...transferAmounts,
            userId: req.userId,
            accountId: account.id,
            type: "transfer",
            transferDirection: "out",
            description: body.description || `Transferencia a ${destination.name}`,
            categoryId: null,
          },
        });
        const incoming = await tx.transaction.create({
          data: {
            ...transferAmounts,
            userId: req.userId,
            accountId: destination.id,
            type: "transfer",
            transferDirection: "in",
            linkedTransactionId: outgoing.id,
            description: body.description || `Transferencia desde ${account.name}`,
            categoryId: null,
          },
        });
        await tx.transaction.update({
          where: { id: outgoing.id },
          data: { linkedTransactionId: incoming.id },
        });
        const transferLinks = [
          ...withAccountSpace(groupIds, account.groupId).map((groupId) => ({
            transactionId: outgoing.id,
            groupId,
          })),
          ...withAccountSpace(groupIds, destination.groupId).map((groupId) => ({
            transactionId: incoming.id,
            groupId,
          })),
        ];
        if (transferLinks.length) {
          await tx.transactionGroupAssignment.createMany({ data: transferLinks });
        }

        await applyBalanceDelta(
          tx,
          account.id,
          getBalanceDelta(
            { type: "transfer", status: "paid", amountArs, amountUsd, transferDirection: "out" },
            { id: account.id, currency: account.currency as "ARS" | "USD", type: account.type }
          )
        );
        await applyBalanceDelta(
          tx,
          destination.id,
          getBalanceDelta(
            { type: "transfer", status: "paid", amountArs, amountUsd, transferDirection: "in" },
            { id: destination.id, currency: destination.currency as "ARS" | "USD", type: destination.type }
          )
        );

        return tx.transaction.findUniqueOrThrow({
          where: { id: outgoing.id },
          include: { groupLinks: { select: { groupId: true } } },
        });
      });
      return reply.code(201).send(serializeTransaction(created));
    }

    // Credit-card transactions are always paid: the purchase already happened.
    const effectiveStatus = account.type === "credit_card" ? "paid" : body.status;
    const balanceDelta = getBalanceDelta(
      {
        type: body.type,
        status: effectiveStatus,
        amountArs,
        amountUsd,
      },
      {
        id: account.id,
        currency: account.currency as "ARS" | "USD",
        type: account.type,
      }
    );

    const created = await app.prisma.$transaction(async (tx) => {
      const row = await tx.transaction.create({
        data: {
          userId: req.userId,
          accountId: body.accountId,
          categoryId: body.categoryId ?? null,
          type: body.type,
          amountArs: toPrismaDecimal(amountArs),
          amountUsd: toPrismaDecimal(amountUsd),
          exchangeRate: toPrismaDecimal(rate),
          currency: body.currency,
          description: body.description ?? null,
          paymentMethod: body.paymentMethod ?? null,
          transactionDate: new Date(body.transactionDate),
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          status: effectiveStatus,
          isRecurring: body.isRecurring,
          recurringRule: body.recurringRule ?? null,
          installmentTotal: body.installmentTotal ?? null,
          installmentCurrent: body.installmentCurrent ?? null,
        },
      });

      const linkIds = withAccountSpace(groupIds, account.groupId);
      if (linkIds.length) {
        await tx.transactionGroupAssignment.createMany({
          data: linkIds.map((groupId) => ({
            transactionId: row.id,
            groupId,
          })),
        });
      }

      await applyBalanceDelta(tx, account.id, balanceDelta);
      return tx.transaction.findUniqueOrThrow({
        where: { id: row.id },
        include: {
          groupLinks: {
            select: {
              groupId: true,
            },
          },
        },
      });
    });

    return reply.code(201).send(serializeTransaction(created));
  });

  app.put("/:id", async (req, reply) => {
    const { id } = TxIdParam.parse(req.params);
    const body = UpdateTransactionBody.parse(req.body);

    const existing = await app.prisma.transaction.findUnique({
      where: { id },
      include: {
        account: {
          select: { id: true, type: true, currency: true, userId: true, groupId: true },
        },
        groupLinks: {
          select: {
            groupId: true,
          },
        },
      },
    });
    if (!existing || !(await canModifyTransaction(app.prisma, existing, req.userId))) {
      return reply.code(404).send({ error: "not_found" });
    }
    if (existing.type === "transfer" || body.type === "transfer") {
      return reply.code(409).send({ error: "transfer_requires_recreation" });
    }
    // Pepper owns its cobros: only the category can change here.
    if (
      isReadOnlyExternal(existing) &&
      Object.entries(body).some(([key, value]) => key !== "categoryId" && value !== undefined)
    ) {
      return reply.code(409).send({ error: "managed_by_integration" });
    }
    // Editing a mirrored expectation (e.g. confirming a Pepper cost) makes it the user's.
    const detachExternal = !!existing.integrationId && !isReadOnlyExternal(existing);

    // Only validate a category that changes: an admin fixing someone else's
    // movement keeps that member's category.
    if (body.categoryId && body.categoryId !== existing.categoryId) {
      const cat = await app.prisma.category.findFirst({
        where: { id: body.categoryId, userId: req.userId },
      });
      if (!cat) return reply.code(404).send({ error: "category_not_found" });
    }

    const currentGroupIds = existing.groupLinks.map((link) => link.groupId);
    const requestedGroupIds =
      body.groupIds !== undefined ? dedupeIds(body.groupIds) : undefined;
    const addedGroupIds = (requestedGroupIds ?? []).filter((g) => !currentGroupIds.includes(g));
    if (
      addedGroupIds.length &&
      !(await allGroupsAtLeast(app.prisma, addedGroupIds, req.userId, "editor"))
    ) {
      return reply.code(404).send({ error: "group_not_found" });
    }

    const accountChanged = body.accountId !== undefined && body.accountId !== existing.accountId;
    const targetAccount = accountChanged
      ? await assertAccountWritable(app.prisma, body.accountId!, req.userId)
      : existing.account;
    if (!targetAccount) return reply.code(404).send({ error: "account_not_found" });

    // Links follow the account: leaving a shared account drops its space link,
    // and the new account's space is always added.
    let nextGroupIds: string[] | undefined = requestedGroupIds;
    if (accountChanged) {
      const base = (requestedGroupIds ?? currentGroupIds).filter(
        (g) => g !== existing.account.groupId
      );
      nextGroupIds = withAccountSpace(base, targetAccount.groupId);
    } else if (nextGroupIds !== undefined) {
      nextGroupIds = withAccountSpace(nextGroupIds, targetAccount.groupId);
    }

    const forcePaid = targetAccount.type === "credit_card";
    const effectiveStatus = forcePaid ? "paid" : body.status;
    const nextStatus = effectiveStatus ?? existing.status;

    let linkedCounterpartAccountType: string | null = null;
    if (existing.linkedTransactionId) {
      const linked = await app.prisma.transaction.findUnique({
        where: { id: existing.linkedTransactionId },
        select: { account: { select: { type: true } } },
      });
      linkedCounterpartAccountType = linked?.account.type ?? null;
    }

    // Recompute dual amounts if amount/currency/rate changed.
    // When a recurring child transitions scheduled/pending to paid, snap the
    // exchange rate to today's rate so the record reflects what was actually used.
    let derived: { amountArs?: string; amountUsd?: string; exchangeRate?: string } = {};
    const transitionToPaid =
      body.status === "paid" &&
      existing.status !== "paid" &&
      existing.recurringParentId !== null;

    if (
      body.amount !== undefined ||
      body.currency !== undefined ||
      body.exchangeRate !== undefined ||
      transitionToPaid
    ) {
      const currency = (body.currency ?? existing.currency) as "ARS" | "USD";
      const rate =
        body.exchangeRate ??
        (transitionToPaid
          ? await getCurrentRate(app.prisma, app.redis, "blue")
          : existing.exchangeRate.toString());
      const amountInCurrency =
        body.amount ??
        (currency === "ARS" ? existing.amountArs.toString() : existing.amountUsd.toString());
      const dual = computeDualAmounts(amountInCurrency, currency, rate);
      derived = { amountArs: dual.amountArs, amountUsd: dual.amountUsd, exchangeRate: rate };
    }

    const previousDelta = getBalanceDelta(
      {
        type: existing.type,
        status: existing.status,
        amountArs: existing.amountArs.toString(),
        amountUsd: existing.amountUsd.toString(),
      },
      {
        id: existing.account.id,
        currency: existing.account.currency as "ARS" | "USD",
        type: existing.account.type,
      },
      linkedCounterpartAccountType
    );

    const nextDelta = getBalanceDelta(
      {
        type: body.type ?? existing.type,
        status: nextStatus,
        amountArs: derived.amountArs ?? existing.amountArs.toString(),
        amountUsd: derived.amountUsd ?? existing.amountUsd.toString(),
      },
      {
        id: targetAccount.id,
        currency: targetAccount.currency as "ARS" | "USD",
        type: targetAccount.type,
      },
      linkedCounterpartAccountType
    );

    const updated = await app.prisma.$transaction(async (tx) => {
      await applyBalanceDelta(tx, existing.account.id, previousDelta?.negated() ?? null);

      const row = await tx.transaction.update({
        where: { id },
        data: {
          ...(detachExternal ? { externalDetached: true } : {}),
          ...(body.accountId !== undefined ? { accountId: body.accountId } : {}),
          ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
          ...(body.type !== undefined ? { type: body.type } : {}),
          ...(body.currency !== undefined ? { currency: body.currency } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.paymentMethod !== undefined ? { paymentMethod: body.paymentMethod } : {}),
          ...(body.transactionDate !== undefined
            ? { transactionDate: new Date(body.transactionDate) }
            : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
            : {}),
          ...(effectiveStatus !== undefined ? { status: effectiveStatus } : {}),
          ...(body.isRecurring !== undefined ? { isRecurring: body.isRecurring } : {}),
          ...(body.recurringRule !== undefined ? { recurringRule: body.recurringRule } : {}),
          ...(body.installmentTotal !== undefined
            ? { installmentTotal: body.installmentTotal }
            : {}),
          ...(body.installmentCurrent !== undefined
            ? { installmentCurrent: body.installmentCurrent }
            : {}),
          ...(derived.amountArs ? { amountArs: toPrismaDecimal(derived.amountArs) } : {}),
          ...(derived.amountUsd ? { amountUsd: toPrismaDecimal(derived.amountUsd) } : {}),
          ...(derived.exchangeRate
            ? { exchangeRate: toPrismaDecimal(derived.exchangeRate) }
            : {}),
        },
      });

      let groupLinks = existing.groupLinks;
      if (nextGroupIds !== undefined) {
        await tx.transactionGroupAssignment.deleteMany({
          where: { transactionId: id },
        });

        if (nextGroupIds.length) {
          await tx.transactionGroupAssignment.createMany({
            data: nextGroupIds.map((groupId) => ({
              transactionId: id,
              groupId,
            })),
          });
        }

        groupLinks = nextGroupIds.map((groupId) => ({ groupId }));
      }

      await applyBalanceDelta(tx, targetAccount.id, nextDelta);
      return { ...row, groupLinks };
    });

    return reply.send(serializeTransaction(updated));
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = TxIdParam.parse(req.params);
    const accountSelect = {
      select: { id: true, type: true, currency: true, userId: true, groupId: true },
    } as const;
    const existing = await app.prisma.transaction.findUnique({
      where: { id },
      include: { account: accountSelect },
    });
    if (!existing || !(await canModifyTransaction(app.prisma, existing, req.userId))) {
      return reply.code(404).send({ error: "not_found" });
    }
    if (isReadOnlyExternal(existing)) {
      return reply.code(409).send({ error: "managed_by_integration" });
    }

    const linked = existing.linkedTransactionId
      ? await app.prisma.transaction.findUnique({
        where: { id: existing.linkedTransactionId },
        include: { account: accountSelect },
      })
      : null;
    if (existing.linkedTransactionId && (!linked || linked.linkedTransactionId !== id)) {
      return reply.code(409).send({ error: "linked_transfer_incomplete" });
    }
    // Deleting a transfer also removes the other leg: the user must be allowed on both.
    if (linked && !(await canModifyTransaction(app.prisma, linked, req.userId))) {
      return reply.code(403).send({ error: "forbidden" });
    }

    const previousDelta = getBalanceDelta(
      {
        type: existing.type,
        status: existing.status,
        amountArs: existing.amountArs.toString(),
        amountUsd: existing.amountUsd.toString(),
        transferDirection: existing.transferDirection,
      },
      {
        id: existing.account.id,
        currency: existing.account.currency as "ARS" | "USD",
        type: existing.account.type,
      },
      linked?.account.type ?? null
    );

    const linkedDelta = linked
      ? getBalanceDelta(
          {
            type: linked.type,
            status: linked.status,
            amountArs: linked.amountArs.toString(),
            amountUsd: linked.amountUsd.toString(),
            transferDirection: linked.transferDirection,
          },
          {
            id: linked.account.id,
            currency: linked.account.currency as "ARS" | "USD",
            type: linked.account.type,
          },
          existing.account.type
        )
      : null;

    await app.prisma.$transaction(async (tx) => {
      await tx.transaction.deleteMany({
        where: { id: { in: linked ? [id, linked.id] : [id] } },
      });
      await applyBalanceDelta(tx, existing.account.id, previousDelta?.negated() ?? null);
      if (linked) {
        await applyBalanceDelta(tx, linked.account.id, linkedDelta?.negated() ?? null);
      }
    });
    // A deleted cost month must not come back on the next sync.
    if (existing.integrationId && existing.externalId) {
      await rememberSkipped(app, existing.integrationId, existing.externalId);
    }

    return reply.code(204).send();
  });

  // Monthly summary: totals by type in both currencies.
  app.get("/summary", async (req) => {
    const q = SummaryQuery.parse(req.query);
    const requestedGroupIds = dedupeIds(q.groupIds);
    const groupFilter = await buildAccessibleGroupFilter(app, req.userId, requestedGroupIds);
    if (groupFilter === false) {
      return {
        year: q.year,
        month: q.month,
        income: { ars: "0", usd: "0" },
        expense: { ars: "0", usd: "0" },
        net: { ars: "0", usd: "0" },
        savingsRate: null,
        byCategory: [],
      };
    }
    const start = new Date(Date.UTC(q.year, q.month - 1, 1));
    const end = new Date(Date.UTC(q.year, q.month, 1));

    const rows = await app.prisma.transaction.findMany({
      where: {
        ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
        ...(groupFilter || {}),
        transactionDate: { gte: start, lt: end },
      },
      select: {
        type: true,
        amountArs: true,
        amountUsd: true,
        categoryId: true,
      },
    });

    let incomeArs = new Decimal(0);
    let incomeUsd = new Decimal(0);
    let expenseArs = new Decimal(0);
    let expenseUsd = new Decimal(0);
    const byCategory: Record<string, { ars: Decimal; usd: Decimal }> = {};

    for (const row of rows) {
      const ars = new Decimal(row.amountArs.toString());
      const usd = new Decimal(row.amountUsd.toString());
      if (row.type === "income") {
        incomeArs = incomeArs.plus(ars);
        incomeUsd = incomeUsd.plus(usd);
      } else if (row.type === "expense") {
        expenseArs = expenseArs.plus(ars);
        expenseUsd = expenseUsd.plus(usd);
        const key = row.categoryId ?? "__uncategorized__";
        const bucket = byCategory[key] ?? { ars: new Decimal(0), usd: new Decimal(0) };
        bucket.ars = bucket.ars.plus(ars);
        bucket.usd = bucket.usd.plus(usd);
        byCategory[key] = bucket;
      }
    }

    const netArs = incomeArs.minus(expenseArs);
    const netUsd = incomeUsd.minus(expenseUsd);
    const savingsRate = incomeArs.gt(0) ? netArs.div(incomeArs).toNumber() : null;

    return {
      year: q.year,
      month: q.month,
      income: { ars: incomeArs.toString(), usd: incomeUsd.toString() },
      expense: { ars: expenseArs.toString(), usd: expenseUsd.toString() },
      net: { ars: netArs.toString(), usd: netUsd.toString() },
      savingsRate,
      byCategory: Object.entries(byCategory).map(([categoryId, value]) => ({
        categoryId: categoryId === "__uncategorized__" ? null : categoryId,
        ars: value.ars.toString(),
        usd: value.usd.toString(),
      })),
    };
  });

  app.get("/cashflow-forecast", async (req) => {
    const q = CashflowForecastQuery.parse(req.query);
    const requestedGroupIds = dedupeIds(q.groupIds);
    const groupFilter = await buildAccessibleGroupFilter(app, req.userId, requestedGroupIds);
    const now = new Date();
    const end = new Date(now.getTime() + q.days * 24 * 60 * 60 * 1000);

    if (groupFilter === false) {
      return {
        from: now.toISOString(),
        to: end.toISOString(),
        items: [],
      };
    }

    const upcoming = await app.prisma.transaction.findMany({
      where: {
        ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
        ...(groupFilter || {}),
        status: { in: ["pending", "scheduled"] },
        OR: [
          { dueDate: { gte: now, lte: end } },
          { dueDate: null, transactionDate: { gte: now, lte: end } },
        ],
      },
      include: {
        groupLinks: {
          select: {
            groupId: true,
          },
        },
      },
      orderBy: [{ dueDate: "asc" }, { transactionDate: "asc" }],
    });

    const templates = await app.prisma.transaction.findMany({
      where: {
        ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
        ...(groupFilter || {}),
        isRecurring: true,
        recurringRule: { not: null },
      },
      include: {
        groupLinks: {
          select: {
            groupId: true,
          },
        },
        recurringChildren: {
          orderBy: { transactionDate: "desc" },
          take: 1,
          select: { transactionDate: true },
        },
      },
    });

    const templateIds = templates.map((template) => template.id);
    const existingRecurring =
      templateIds.length > 0
        ? await app.prisma.transaction.findMany({
            where: {
              ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
              ...(groupFilter || {}),
              recurringParentId: { in: templateIds },
              transactionDate: { gte: now, lte: end },
            },
            select: {
              recurringParentId: true,
              transactionDate: true,
            },
          })
        : [];
    const existingByParentAndDate = new Set(
      existingRecurring.map((row) => `${row.recurringParentId}:${row.transactionDate.toISOString()}`)
    );

    const virtualRecurring = templates.flatMap((template) => {
      if (!template.recurringRule) return [];

      const occurrences: ReturnType<typeof serializeVirtualRecurring>[] = [];
      const lastGenerated = template.recurringChildren[0]?.transactionDate ?? null;
      const anchor = lastGenerated ?? template.transactionDate;
      let cursor = nextRecurringOnOrAfter(anchor, template.recurringRule, now);
      let guard = 0;

      while (cursor <= end) {
        const key = `${template.id}:${cursor.toISOString()}`;
        if (!existingByParentAndDate.has(key)) {
          occurrences.push(serializeVirtualRecurring(template, cursor));
        }
        cursor = advanceRecurringDate(cursor, template.recurringRule);
        guard += 1;
        if (guard > 120) break;
      }

      return occurrences;
    });

    const items = [...upcoming.map(serializeTransaction), ...virtualRecurring].sort(
      (left, right) =>
        new Date(left.dueDate ?? left.transactionDate).getTime() -
        new Date(right.dueDate ?? right.transactionDate).getTime()
    );

    return {
      from: now.toISOString(),
      to: end.toISOString(),
      items,
    };
  });

  // Calendar of a date range: movements (by due date when set), recurring
  // occurrences not generated yet, and credit card closings and due dates.
  app.get("/calendar", async (req, reply) => {
    const q = CalendarQuery.parse(req.query);
    const from = new Date(q.from);
    const to = new Date(q.to);
    if (!(to > from) || to.getTime() - from.getTime() > 62 * 24 * 60 * 60 * 1000) {
      return reply.code(400).send({ error: "invalid_range" });
    }
    const requestedGroupIds = dedupeIds(q.groupIds);
    const groupFilter = await buildAccessibleGroupFilter(app, req.userId, requestedGroupIds);
    if (groupFilter === false) return { from: q.from, to: q.to, items: [], cards: [] };

    const scope: Prisma.TransactionWhereInput = {
      ...(requestedGroupIds.length ? {} : personalTransactionWhere(req.userId)),
      ...(groupFilter || {}),
    };

    const rows = await app.prisma.transaction.findMany({
      where: {
        ...scope,
        // Only the outgoing side of a transfer. (NOT {in} would also drop nulls.)
        AND: [
          { OR: [{ transferDirection: null }, { transferDirection: "out" }] },
          {
            OR: [
              { dueDate: { gte: from, lte: to } },
              { dueDate: null, transactionDate: { gte: from, lte: to } },
            ],
          },
        ],
      },
      include: { groupLinks: { select: { groupId: true } } },
      orderBy: [{ transactionDate: "asc" }, { id: "asc" }],
      take: 2000,
    });

    const now = new Date();
    const virtualFrom = from > now ? from : now;
    const templates =
      to > virtualFrom
        ? await app.prisma.transaction.findMany({
            where: { ...scope, isRecurring: true, recurringRule: { not: null } },
            include: {
              groupLinks: { select: { groupId: true } },
              recurringChildren: {
                orderBy: { transactionDate: "desc" },
                take: 1,
                select: { transactionDate: true },
              },
            },
          })
        : [];
    const generated = templates.length
      ? await app.prisma.transaction.findMany({
          where: {
            recurringParentId: { in: templates.map((t) => t.id) },
            transactionDate: { gte: virtualFrom, lte: to },
          },
          select: { recurringParentId: true, transactionDate: true },
        })
      : [];
    const generatedKeys = new Set(
      generated.map((row) => `${row.recurringParentId}:${row.transactionDate.toISOString()}`)
    );
    const virtual = templates.flatMap((template) => {
      if (!template.recurringRule) return [];
      const out: ReturnType<typeof serializeVirtualRecurring>[] = [];
      const anchor = template.recurringChildren[0]?.transactionDate ?? template.transactionDate;
      let cursor = nextRecurringOnOrAfter(anchor, template.recurringRule, virtualFrom);
      let guard = 0;
      while (cursor <= to && guard < 120) {
        if (!generatedKeys.has(`${template.id}:${cursor.toISOString()}`)) {
          out.push(serializeVirtualRecurring(template, cursor));
        }
        cursor = advanceRecurringDate(cursor, template.recurringRule);
        guard += 1;
      }
      return out;
    });

    // Credit cards of the scope: personal cards, or the space's shared cards.
    const cardAccounts = await app.prisma.account.findMany({
      where: {
        type: "credit_card",
        closingDay: { not: null },
        ...(requestedGroupIds.length
          ? { groupId: { in: requestedGroupIds } }
          : personalAccountWhere(req.userId)),
      },
    });
    const cards = [];
    for (const card of cardAccounts) {
      if (card.closingDay == null || (card.dueDay == null && card.dueDaysAfterClosing == null)) continue;
      const rule = {
        dueDay: card.dueDay,
        dueMonthOffset: card.dueMonthOffset,
        dueDaysAfterClosing: card.dueDaysAfterClosing,
      };
      const firstMonth = from.getUTCFullYear() * 12 + from.getUTCMonth() - 2;
      const lastMonth = to.getUTCFullYear() * 12 + to.getUTCMonth() + 1;
      const cycles = [];
      for (let ym = firstMonth - 1; ym <= lastMonth; ym += 1) {
        cycles.push(creditCardCycle(Math.floor(ym / 12), ym % 12, card.closingDay, rule));
      }
      const txs = await app.prisma.transaction.findMany({
        where: {
          accountId: card.id,
          type: { in: ["expense", "transfer"] },
          transactionDate: { gt: cycles[0]!.close, lte: cycles[cycles.length - 1]!.due },
        },
        select: {
          type: true,
          transferDirection: true,
          currency: true,
          amountArs: true,
          amountUsd: true,
          transactionDate: true,
        },
      });
      for (let i = 1; i < cycles.length; i += 1) {
        const prev = cycles[i - 1]!;
        const cyc = cycles[i]!;
        const closeIn = cyc.close >= from && cyc.close <= to;
        const dueIn = cyc.due >= from && cyc.due <= to;
        if (!closeIn && !dueIn) continue;
        const statement = { ars: new Decimal(0), usd: new Decimal(0) };
        const paid = { ars: new Decimal(0), usd: new Decimal(0) };
        for (const tx of txs) {
          const day = startOfUtcDay(tx.transactionDate);
          const isArs = tx.currency === "ARS";
          const amount = new Decimal((isArs ? tx.amountArs : tx.amountUsd).toString());
          if (tx.type === "expense" && day > prev.close && day <= cyc.close) {
            if (isArs) statement.ars = statement.ars.plus(amount);
            else statement.usd = statement.usd.plus(amount);
          } else if (tx.type === "transfer" && tx.transferDirection === "in" && day > prev.due && day <= cyc.due) {
            if (isArs) paid.ars = paid.ars.plus(amount);
            else paid.usd = paid.usd.plus(amount);
          }
        }
        cards.push({
          accountId: card.id,
          accountName: card.name,
          currency: card.currency,
          closeDate: cyc.close.toISOString(),
          dueDate: cyc.due.toISOString(),
          closeInRange: closeIn,
          dueInRange: dueIn,
          statement: { ars: statement.ars.toString(), usd: statement.usd.toString() },
          paid: { ars: paid.ars.toString(), usd: paid.usd.toString() },
        });
      }
    }

    return {
      from: q.from,
      to: q.to,
      items: [...rows.map(serializeTransaction), ...virtual],
      cards,
    };
  });
};

export default transactionRoutes;

function dedupeIds(ids: string[] | undefined) {
  return [...new Set((ids ?? []).filter(Boolean))];
}

async function buildAccessibleGroupFilter(
  app: Parameters<FastifyPluginAsync>[0],
  userId: string,
  groupIds: string[]
): Promise<Prisma.TransactionWhereInput | false | null> {
  if (!groupIds.length) return null;

  const groups = await app.prisma.transactionGroup.findMany({
    where: {
      AND: [accessibleGroupWhere(userId), { id: { in: groupIds } }],
    },
    select: { id: true },
  });
  if (groups.length !== groupIds.length) return false;

  return {
    groupLinks: {
      some: {
        groupId: { in: groupIds },
      },
    },
  };
}

type RecurringForecastTemplate = Prisma.TransactionGetPayload<{
  include: {
    groupLinks: {
      select: {
        groupId: true;
      };
    };
    recurringChildren: {
      orderBy: {
        transactionDate: "desc";
      };
      take: 1;
      select: {
        transactionDate: true;
      };
    };
  };
}>;

function nextRecurringOnOrAfter(anchor: Date, rule: string, min: Date) {
  let cursor = advanceRecurringDate(anchor, rule);
  if (cursor >= min) return cursor;

  const stepDays = rule === "weekly" ? 7 : rule === "biweekly" ? 14 : null;
  if (stepDays) {
    const stepMs = stepDays * 24 * 60 * 60 * 1000;
    const jumps = Math.max(0, Math.floor((min.getTime() - cursor.getTime()) / stepMs));
    cursor = new Date(cursor.getTime() + jumps * stepMs);
  } else if (rule === "monthly") {
    const cursorMonth = cursor.getUTCFullYear() * 12 + cursor.getUTCMonth();
    const minMonth = min.getUTCFullYear() * 12 + min.getUTCMonth();
    const jumps = Math.max(0, minMonth - cursorMonth - 1);
    if (jumps > 0) cursor.setUTCMonth(cursor.getUTCMonth() + jumps);
  } else if (rule === "yearly") {
    const jumps = Math.max(0, min.getUTCFullYear() - cursor.getUTCFullYear() - 1);
    if (jumps > 0) cursor.setUTCFullYear(cursor.getUTCFullYear() + jumps);
  }

  let guard = 0;
  while (cursor < min && guard < 120) {
    cursor = advanceRecurringDate(cursor, rule);
    guard += 1;
  }
  return cursor;
}

function serializeVirtualRecurring(template: RecurringForecastTemplate, transactionDate: Date) {
  return {
    id: `forecast:${template.id}:${transactionDate.toISOString()}`,
    accountId: template.accountId,
    categoryId: template.categoryId,
    groupIds: template.groupLinks?.map((link) => link.groupId) ?? [],
    type: template.type,
    amountArs: template.amountArs.toString(),
    amountUsd: template.amountUsd.toString(),
    exchangeRate: template.exchangeRate.toString(),
    currency: template.currency,
    description: template.description,
    paymentMethod: template.paymentMethod,
    transactionDate: transactionDate.toISOString(),
    dueDate: null,
    status: "scheduled",
    isRecurring: false,
    recurringRule: null,
    recurringParentId: template.id,
    linkedTransactionId: null,
    installmentTotal: template.installmentTotal,
    installmentCurrent: template.installmentCurrent,
    createdAt: template.createdAt.toISOString(),
  };
}
