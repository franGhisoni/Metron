import type { FastifyPluginAsync } from "fastify";
import {
  CategoryIdParam,
  CreateCategoryBody,
  UpdateCategoryBody,
} from "./schemas.js";
import { z } from "zod";
import { getSpaceRole } from "../groups/access.js";

const CategoriesQuery = z.object({ groupId: z.string().min(1).optional() });

const categoryRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  // With ?groupId, also returns the categories of the space's members so shared
  // views can label movements recorded by others. Only the user's own are editable.
  app.get("/", async (req) => {
    const { groupId } = CategoriesQuery.parse(req.query);
    let userIds = [req.userId];
    if (groupId && (await getSpaceRole(app.prisma, groupId, req.userId))) {
      const group = await app.prisma.transactionGroup.findUniqueOrThrow({
        where: { id: groupId },
        select: { userId: true, members: { select: { userId: true } } },
      });
      userIds = [...new Set([req.userId, group.userId, ...group.members.map((m) => m.userId)])];
    }
    return app.prisma.category.findMany({
      where: { userId: { in: userIds } },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });
  });

  app.post("/", async (req, reply) => {
    const body = CreateCategoryBody.parse(req.body);

    if (body.parentId) {
      const parent = await app.prisma.category.findFirst({
        where: { id: body.parentId, userId: req.userId },
      });
      if (!parent) return reply.code(404).send({ error: "parent_not_found" });
    }

    const created = await app.prisma.category.create({
      data: { ...body, userId: req.userId, parentId: body.parentId ?? null },
    });
    return reply.code(201).send(created);
  });

  app.put("/:id", async (req, reply) => {
    const { id } = CategoryIdParam.parse(req.params);
    const body = UpdateCategoryBody.parse(req.body);

    const existing = await app.prisma.category.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) return reply.code(404).send({ error: "not_found" });

    if (body.parentId !== undefined && body.parentId !== null) {
      if (body.parentId === id) {
        return reply.code(400).send({ error: "cannot_parent_to_self" });
      }
      const parent = await app.prisma.category.findFirst({
        where: { id: body.parentId, userId: req.userId },
      });
      if (!parent) return reply.code(404).send({ error: "parent_not_found" });
    }

    const updated = await app.prisma.category.update({ where: { id }, data: body });
    return reply.send(updated);
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = CategoryIdParam.parse(req.params);
    const existing = await app.prisma.category.findFirst({
      where: { id, userId: req.userId },
    });
    if (!existing) return reply.code(404).send({ error: "not_found" });

    await app.prisma.$transaction([
      app.prisma.category.updateMany({
        where: { parentId: id },
        data: { parentId: null },
      }),
      app.prisma.category.delete({ where: { id } }),
    ]);
    return reply.code(204).send();
  });
};

export default categoryRoutes;
