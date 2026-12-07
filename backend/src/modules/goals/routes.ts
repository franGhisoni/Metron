import type { FastifyPluginAsync } from "fastify";
import { toPrismaDecimal, Decimal } from "../../lib/decimal.js";
import { CreateGoalBody, GoalIdParam, UpdateGoalBody, GoalCheckInBody } from "./schemas.js";
import { serializeGoal } from "./service.js";
import { monthKey, plannedBalanceAt } from "./planning.js";
import { argentinaCalendarDay } from "../../lib/dates.js";
import { getGoalFinances } from "./finances.js";

const goalRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);
  app.get("/finances", async (req) => getGoalFinances(app.prisma, app.redis, req.userId));

  app.get("/", async (req) => {
    const rows = await app.prisma.savingsGoal.findMany({
      where: { userId: req.userId },
      orderBy: [{ status: "asc" }, { targetDate: "asc" }, { createdAt: "asc" }],
      include: { checkIns: { orderBy: { month: "asc" } } },
    });
    return rows.map(serializeGoal);
  });

  app.post("/", async (req, reply) => {
    const body = CreateGoalBody.parse(req.body);
    const created = await app.prisma.savingsGoal.create({
      data: {
        userId: req.userId,
        name: body.name,
        targetAmount: toPrismaDecimal(body.targetAmount),
        currency: body.currency,
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        currentAmount: toPrismaDecimal(body.currentAmount),
        initialAmount: toPrismaDecimal(body.currentAmount),
        monthlyContribution: toPrismaDecimal(body.monthlyContribution),
        annualReturnPct: toPrismaDecimal(body.annualReturnPct),
        status: body.status,
      },
      include: { checkIns: true },
    });
    return reply.code(201).send(serializeGoal(created));
  });

  app.put("/:id", async (req, reply) => {
    const { id } = GoalIdParam.parse(req.params);
    const body = UpdateGoalBody.parse(req.body);

    const updated = await app.prisma.$transaction(async (tx) => {
      // Serialize edits and check-ins for the same goal; never lose a concurrent balance.
      await tx.$queryRaw`SELECT "id" FROM "SavingsGoal" WHERE "id" = ${id} AND "userId" = ${req.userId} FOR UPDATE`;
      const existing = await tx.savingsGoal.findFirst({ where: { id, userId: req.userId }, include: { checkIns: true } });
      if (!existing) return null;
      if (body.currency !== undefined && body.currency !== existing.currency) {
        throw Object.assign(new Error("goal_currency_is_fixed"), { statusCode: 400 });
      }
      if (body.currentAmount !== undefined && !new Decimal(body.currentAmount).eq(existing.currentAmount.toString())) {
        throw Object.assign(new Error("use_monthly_check_in_to_update_balance"), { statusCode: 400 });
      }
      const replan = (body.monthlyContribution !== undefined && !new Decimal(body.monthlyContribution).eq(existing.monthlyContribution.toString()))
        || (body.annualReturnPct !== undefined && !new Decimal(body.annualReturnPct).eq(existing.annualReturnPct.toString()))
        || (body.status === "active" && existing.status !== "active");
      const now = new Date();
      const day = argentinaCalendarDay(now);
      const alreadyChecked = existing.checkIns.some((entry) => entry.month === monthKey(day));
      const planStartDate = alreadyChecked ? new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 1, 12)) : now;
      return tx.savingsGoal.update({ where: { id }, data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.targetAmount !== undefined
          ? { targetAmount: toPrismaDecimal(body.targetAmount) }
          : {}),
        ...(body.currency !== undefined ? { currency: body.currency } : {}),
        ...(body.targetDate !== undefined
          ? { targetDate: body.targetDate ? new Date(body.targetDate) : null }
          : {}),
        ...(body.monthlyContribution !== undefined ? { monthlyContribution: toPrismaDecimal(body.monthlyContribution) } : {}),
        ...(body.annualReturnPct !== undefined ? { annualReturnPct: toPrismaDecimal(body.annualReturnPct) } : {}),
        ...(replan ? { initialAmount: existing.currentAmount, planStartDate } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      }, include: { checkIns: true } });
    });
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return reply.send(serializeGoal(updated));
  });

  app.put("/:id/check-in", async (req, reply) => {
    const { id } = GoalIdParam.parse(req.params);
    const body = GoalCheckInBody.parse(req.body);
    const updated = await app.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SavingsGoal" WHERE "id" = ${id} AND "userId" = ${req.userId} FOR UPDATE`;
      const goal = await tx.savingsGoal.findFirst({ where: { id, userId: req.userId } });
      if (!goal) return null;
      const month = monthKey(argentinaCalendarDay());
      await tx.goalCheckIn.upsert({
        where: { goalId_month: { goalId: id, month } },
        create: { goalId: id, month, balance: toPrismaDecimal(body.balance), plannedBalance: toPrismaDecimal(plannedBalanceAt(goal, month)) },
        update: { balance: toPrismaDecimal(body.balance) },
      });
      return tx.savingsGoal.update({ where: { id },
        data: { currentAmount: toPrismaDecimal(body.balance) }, include: { checkIns: true } });
    });
    if (!updated) return reply.code(404).send({ error: "not_found" });
    return serializeGoal(updated);
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = GoalIdParam.parse(req.params);
    const existing = await app.prisma.savingsGoal.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) return reply.code(404).send({ error: "not_found" });

    await app.prisma.savingsGoal.delete({ where: { id } });
    return reply.code(204).send();
  });
};

export default goalRoutes;
