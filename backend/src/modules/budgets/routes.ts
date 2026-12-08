import type { FastifyPluginAsync } from "fastify";
import { getSpaceRole, roleAtLeast } from "../groups/access.js";
import { toPrismaDecimal } from "../../lib/decimal.js";
import { BudgetIdParam, BudgetsQuery, UpsertBudgetBody } from "./schemas.js";
import { categoryKey, getBudgetMonth, scopeBudgetWhere } from "./service.js";

const budgetRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  /** Personal budgets are the owner's; a space's need viewer to read, admin to change. */
  const canInScope = async (userId: string, groupId: string | null, write: boolean) => {
    if (!groupId) return true;
    const role = await getSpaceRole(app.prisma, groupId, userId);
    return roleAtLeast(role, write ? "admin" : "viewer");
  };

  app.get("/", async (req, reply) => {
    const q = BudgetsQuery.parse(req.query);
    const groupId = q.groupIds?.[0] ?? null;
    if (!(await canInScope(req.userId, groupId, false))) {
      return reply.code(404).send({ error: "not_found" });
    }
    const data = await getBudgetMonth(app.prisma, req.userId, groupId, q.year, q.month);
    return { ...data, canEdit: await canInScope(req.userId, groupId, true) };
  });

  // One budget per category name and scope: setting it again updates the amount.
  app.put("/", async (req, reply) => {
    const body = UpsertBudgetBody.parse(req.body);
    const groupId = body.groupId ?? null;
    if (!(await canInScope(req.userId, groupId, true))) {
      return reply.code(403).send({ error: "forbidden" });
    }
    const category = await app.prisma.category.findFirst({
      where: { id: body.categoryId, userId: req.userId, type: "expense" },
    });
    if (!category) return reply.code(404).send({ error: "category_not_found" });

    const key = categoryKey(category.name);
    const existing = (
      await app.prisma.budget.findMany({
        where: scopeBudgetWhere(req.userId, groupId),
        include: { category: { select: { name: true } } },
      })
    ).find((budget) => categoryKey(budget.category.name) === key);

    const data = {
      categoryId: category.id,
      amount: toPrismaDecimal(body.amount),
      currency: body.currency,
    };
    const budget = existing
      ? await app.prisma.budget.update({ where: { id: existing.id }, data })
      : await app.prisma.budget.create({ data: { ...data, userId: req.userId, groupId } });
    return reply.code(existing ? 200 : 201).send({ id: budget.id });
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = BudgetIdParam.parse(req.params);
    const budget = await app.prisma.budget.findUnique({ where: { id } });
    const allowed =
      budget &&
      (budget.groupId
        ? await canInScope(req.userId, budget.groupId, true)
        : budget.userId === req.userId);
    if (!budget || !allowed) return reply.code(404).send({ error: "not_found" });
    await app.prisma.budget.delete({ where: { id } });
    return reply.code(204).send();
  });
};

export default budgetRoutes;
