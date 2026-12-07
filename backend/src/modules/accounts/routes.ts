import type { FastifyPluginAsync } from "fastify";
import {
  AccountIdParam,
  CreateAccountBody,
  PayCreditCardBody,
  UpdateAccountBody,
} from "./schemas.js";
import { assertAccountWritable, serializeAccount } from "./service.js";
import { assignStatement, computeCreditCardStatus } from "./creditCard.js";
import { toPrismaDecimal, serializeDecimal, Decimal } from "../../lib/decimal.js";
import { getCurrentRate } from "../rates/service.js";
import { computeDualAmounts, serializeTransaction } from "../transactions/service.js";
import { argentinaCalendarDay } from "../../lib/dates.js";
import {
  findAccessibleAccount,
  getSpaceRole,
  getSpaceRoles,
  roleAtLeast,
  visibleAccountWhere,
  withAccountSpace,
} from "../groups/access.js";

const accountRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  // Personal accounts plus the shared accounts of every space the user belongs to.
  app.get("/", async (req) => {
    const rows = await app.prisma.account.findMany({
      where: visibleAccountWhere(req.userId),
      orderBy: { createdAt: "asc" },
    });
    const groupIds = [...new Set(rows.flatMap((row) => (row.groupId ? [row.groupId] : [])))];
    const roles = await getSpaceRoles(app.prisma, groupIds, req.userId);
    return rows.map((row) =>
      serializeAccount(row, row.groupId ? roles.get(row.groupId) ?? "viewer" : "owner")
    );
  });

  app.post("/", async (req, reply) => {
    const body = CreateAccountBody.parse(req.body);
    if (body.groupId) {
      const role = await getSpaceRole(app.prisma, body.groupId, req.userId);
      if (!role) return reply.code(404).send({ error: "group_not_found" });
      if (!roleAtLeast(role, "admin")) return reply.code(403).send({ error: "forbidden" });
    }
    const created = await app.prisma.account.create({
      data: {
        userId: req.userId,
        groupId: body.groupId ?? null,
        name: body.name,
        type: body.type,
        currency: body.currency,
        balance: toPrismaDecimal(body.balance),
        closingDay: body.closingDay ?? null,
        dueDaysAfterClosing: body.dueDaysAfterClosing ?? null,
        dueDay: body.dueDay ?? null,
        dueMonthOffset: body.dueMonthOffset ?? null,
        creditLimit: body.creditLimit ? toPrismaDecimal(body.creditLimit) : null,
      },
    });
    return reply.code(201).send(serializeAccount(created));
  });

  app.put("/:id", async (req, reply) => {
    const { id } = AccountIdParam.parse(req.params);
    const body = UpdateAccountBody.parse(req.body);

    const owned = await findAccessibleAccount(app.prisma, id, req.userId, "admin");
    if (!owned) return reply.code(404).send({ error: "not_found" });

    const nextClosingDay = body.closingDay ?? owned.closingDay;
    const nextDueDay = body.dueDay ?? owned.dueDay;
    const nextDueMonthOffset = body.dueMonthOffset ?? owned.dueMonthOffset;
    if (owned.type === "credit_card" && (nextDueDay == null) !== (nextDueMonthOffset == null)) {
      return reply.code(400).send({ error: "incomplete_due_rule" });
    }
    if (owned.type === "credit_card" && nextDueDay != null && nextDueMonthOffset != null &&
        nextClosingDay != null && nextDueMonthOffset === 0 && nextDueDay <= nextClosingDay) {
      return reply.code(400).send({ error: "due_must_follow_close" });
    }

    const changesLedgerBasis =
      (body.type !== undefined && body.type !== owned.type) ||
      (body.currency !== undefined && body.currency !== owned.currency) ||
      (body.balance !== undefined && !toPrismaDecimal(body.balance).equals(owned.balance));
    if (changesLedgerBasis) {
      const txCount = await app.prisma.transaction.count({ where: { accountId: id } });
      if (txCount > 0) return reply.code(409).send({ error: "account_has_transactions" });
    }

    const updated = await app.prisma.account.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.currency !== undefined ? { currency: body.currency } : {}),
        ...(body.balance !== undefined ? { balance: toPrismaDecimal(body.balance) } : {}),
        ...(body.closingDay !== undefined ? { closingDay: body.closingDay } : {}),
        ...(body.dueDaysAfterClosing !== undefined
          ? { dueDaysAfterClosing: body.dueDaysAfterClosing }
          : {}),
        ...(body.dueDay !== undefined ? { dueDay: body.dueDay } : {}),
        ...(body.dueMonthOffset !== undefined ? { dueMonthOffset: body.dueMonthOffset } : {}),
        ...(body.creditLimit !== undefined
          ? { creditLimit: toPrismaDecimal(body.creditLimit) }
          : {}),
      },
    });
    const role = updated.groupId
      ? (await getSpaceRole(app.prisma, updated.groupId, req.userId)) ?? "viewer"
      : "owner";
    return reply.send(serializeAccount(updated, role));
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = AccountIdParam.parse(req.params);
    const owned = await findAccessibleAccount(app.prisma, id, req.userId, "admin");
    if (!owned) return reply.code(404).send({ error: "not_found" });

    const txCount = await app.prisma.transaction.count({ where: { accountId: id } });
    if (txCount > 0) {
      return reply.code(409).send({
        error: "account_has_transactions",
        count: txCount,
      });
    }
    await app.prisma.account.delete({ where: { id } });
    return reply.code(204).send();
  });

  app.get("/:id/credit-card-status", async (req, reply) => {
    const { id } = AccountIdParam.parse(req.params);
    const acc = await findAccessibleAccount(app.prisma, id, req.userId, "viewer");
    if (!acc) return reply.code(404).send({ error: "not_found" });
    if (acc.type !== "credit_card" || acc.closingDay == null ||
        (acc.dueDay == null && acc.dueDaysAfterClosing == null)) {
      return reply.code(400).send({ error: "not_a_credit_card" });
    }

    const today = argentinaCalendarDay();
    const status = computeCreditCardStatus(acc.closingDay, {
      dueDay: acc.dueDay,
      dueMonthOffset: acc.dueMonthOffset,
      dueDaysAfterClosing: acc.dueDaysAfterClosing,
    }, today);

    // Statement = charges (expenses) minus payments (incoming transfers).
    // Breakdown by ORIGINAL currency of each tx (not converted) — a card can carry
    // both ARS and USD charges side-by-side (e.g. local purchases + Netflix).
    const txs = await app.prisma.transaction.findMany({
      where: {
        accountId: id,
        type: { in: ["expense", "transfer"] },
      },
      select: {
        type: true,
        currency: true,
        amountArs: true,
        amountUsd: true,
        transactionDate: true,
      },
    });

    let currentArs = new Decimal(0);
    let currentUsd = new Decimal(0);
    let nextArs = new Decimal(0);
    let nextUsd = new Decimal(0);
    // Parallel tally in CARD currency (using dual amounts) for utilization only.
    let currentInCardCurrency = new Decimal(0);

    for (const tx of txs) {
      const bucket = assignStatement(tx.transactionDate, status, tx.type === "transfer");
      if (!bucket) continue;
      const sign = tx.type === "expense" ? 1 : -1;
      const isArs = tx.currency === "ARS";
      const originalAmount = new Decimal((isArs ? tx.amountArs : tx.amountUsd).toString()).mul(sign);
      if (bucket === "current") {
        if (isArs) currentArs = currentArs.plus(originalAmount);
        else currentUsd = currentUsd.plus(originalAmount);
        const inCard =
          acc.currency === "ARS" ? tx.amountArs.toString() : tx.amountUsd.toString();
        currentInCardCurrency = currentInCardCurrency.plus(new Decimal(inCard).mul(sign));
      } else {
        if (isArs) nextArs = nextArs.plus(originalAmount);
        else nextUsd = nextUsd.plus(originalAmount);
      }
    }

    const creditLimit = serializeDecimal(acc.creditLimit);
    const utilization = creditLimit ? currentInCardCurrency.div(creditLimit).toNumber() : null;

    return reply.send({
      accountId: acc.id,
      currency: acc.currency,
      creditLimit,
      ...status,
      currentStatement: {
        ars: currentArs.toString(),
        usd: currentUsd.toString(),
      },
      nextStatement: {
        ars: nextArs.toString(),
        usd: nextUsd.toString(),
      },
      utilization,
    });
  });

  app.post("/:id/pay", async (req, reply) => {
    const { id } = AccountIdParam.parse(req.params);
    const body = PayCreditCardBody.parse(req.body);

    const cc = await assertAccountWritable(app.prisma, id, req.userId);
    if (!cc) return reply.code(404).send({ error: "not_found" });
    if (cc.type !== "credit_card") {
      return reply.code(400).send({ error: "not_a_credit_card" });
    }
    if (body.sourceAccountId === id) {
      return reply.code(400).send({ error: "source_equals_destination" });
    }

    const source = await assertAccountWritable(app.prisma, body.sourceAccountId, req.userId);
    if (!source) return reply.code(404).send({ error: "source_not_found" });
    if (source.type === "credit_card") {
      return reply.code(400).send({ error: "source_cannot_be_credit_card" });
    }

    const rate = await getCurrentRate(app.prisma, app.redis, "blue");
    const { amountArs, amountUsd } = computeDualAmounts(body.amount, body.currency, rate);
    const txDate = new Date(body.transactionDate);

    const sourceName = source.name;
    const ccName = cc.name;
    const sourceDescription = body.description ?? `Pago tarjeta ${ccName}`;
    const ccDescription = body.description ?? `Pago recibido desde ${sourceName}`;

    // Deduct from source account in its own currency (convert if mismatched).
    const sourceDelta =
      body.currency === source.currency
        ? body.amount
        : source.currency === "ARS"
          ? amountArs
          : amountUsd;

    const [sourceTx, ccTx] = await app.prisma.$transaction(async (tx) => {
      const created1 = await tx.transaction.create({
        data: {
          userId: req.userId,
          accountId: source.id,
          categoryId: null,
          type: "transfer",
          transferDirection: "out",
          amountArs: toPrismaDecimal(amountArs),
          amountUsd: toPrismaDecimal(amountUsd),
          exchangeRate: toPrismaDecimal(rate),
          currency: body.currency,
          description: sourceDescription,
          paymentMethod: null,
          transactionDate: txDate,
          dueDate: null,
          status: "paid",
          isRecurring: false,
          recurringRule: null,
        },
      });
      const created2 = await tx.transaction.create({
        data: {
          userId: req.userId,
          accountId: cc.id,
          categoryId: null,
          type: "transfer",
          transferDirection: "in",
          amountArs: toPrismaDecimal(amountArs),
          amountUsd: toPrismaDecimal(amountUsd),
          exchangeRate: toPrismaDecimal(rate),
          currency: body.currency,
          description: ccDescription,
          paymentMethod: null,
          transactionDate: txDate,
          dueDate: null,
          status: "paid",
          isRecurring: false,
          recurringRule: null,
          linkedTransactionId: created1.id,
        },
      });
      await tx.transaction.update({
        where: { id: created1.id },
        data: { linkedTransactionId: created2.id },
      });
      const links = [
        ...withAccountSpace([], source.groupId).map((groupId) => ({ transactionId: created1.id, groupId })),
        ...withAccountSpace([], cc.groupId).map((groupId) => ({ transactionId: created2.id, groupId })),
      ];
      if (links.length) await tx.transactionGroupAssignment.createMany({ data: links });
      await tx.account.update({
        where: { id: source.id },
        data: { balance: { increment: toPrismaDecimal("-" + sourceDelta) } },
      });
      const refreshedSource = await tx.transaction.findUnique({ where: { id: created1.id } });
      return [refreshedSource!, created2] as const;
    });

    return reply.code(201).send({
      sourceTransaction: serializeTransaction(sourceTx),
      creditCardTransaction: serializeTransaction(ccTx),
    });
  });
};

export default accountRoutes;
