import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { Prisma, SpaceIntegration } from "@prisma/client";
import { z } from "zod";
import { getSpaceRole, roleAtLeast, type SpaceRole } from "../groups/access.js";
import { applyBalanceDelta, getBalanceDelta } from "../transactions/balance.js";
import { encryptSecret, decryptSecret } from "./crypto.js";
import { IntegrationError, fetchPepperExport, normalizeBaseUrl } from "./pepper.js";
import { readSettings, syncIntegration } from "./sync.js";

const IdParam = z.object({ id: z.string().min(1) });
const Token = z.string().trim().min(24).max(512);

const CreateBody = z.object({
  groupId: z.string().min(1),
  provider: z.literal("pepper"),
  baseUrl: z.string().min(1).max(300),
  token: Token,
});

const UpdateBody = z.object({
  baseUrl: z.string().min(1).max(300).optional(),
  token: Token.optional(),
  accountMap: z.record(z.string().min(1), z.string().min(1)).optional(),
  fallbackAccountId: z.string().min(1).nullable().optional(),
  costMonths: z.number().int().min(1).max(12).optional(),
});

const ListQuery = z.object({ groupId: z.string().min(1).optional() });
const DeleteQuery = z.object({ purge: z.enum(["true", "false"]).optional() });

export const serializeIntegration = (i: SpaceIntegration) => {
  const settings = readSettings(i);
  return {
    id: i.id,
    groupId: i.groupId,
    provider: i.provider,
    baseUrl: i.baseUrl,
    lastSyncAt: i.lastSyncAt?.toISOString() ?? null,
    lastError: i.lastError,
    lastResult: i.lastResult ?? null,
    settings: {
      accountMap: settings.accountMap ?? {},
      fallbackAccountId: settings.fallbackAccountId ?? null,
      costMonths: settings.costMonths ?? 3,
    },
    createdAt: i.createdAt.toISOString(),
  };
};

const sendIntegrationError = (reply: FastifyReply, err: unknown) => {
  if (err instanceof IntegrationError) {
    const status = err.code === "integration_invalid_url" ? 400 : 502;
    return reply.code(status).send({ error: err.code });
  }
  throw err;
};

const integrationRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  const loadWithRole = async (id: string, userId: string, min: SpaceRole) => {
    const integration = await app.prisma.spaceIntegration.findUnique({ where: { id } });
    if (!integration) return null;
    const role = await getSpaceRole(app.prisma, integration.groupId, userId);
    return roleAtLeast(role, min) ? integration : null;
  };

  const syncQuietly = async (id: string) => {
    try {
      await syncIntegration(app, id);
    } catch (err) {
      app.log.warn({ err, integrationId: id }, "integration sync failed");
    }
    return app.prisma.spaceIntegration.findUniqueOrThrow({ where: { id } });
  };

  // Only managers see integrations: they carry the connected system's address.
  app.get("/", async (req) => {
    const { groupId } = ListQuery.parse(req.query);
    const rows = await app.prisma.spaceIntegration.findMany({
      where: groupId ? { groupId } : {},
      orderBy: { createdAt: "asc" },
    });
    const visible: SpaceIntegration[] = [];
    for (const row of rows) {
      const role = await getSpaceRole(app.prisma, row.groupId, req.userId);
      if (roleAtLeast(role, "admin")) visible.push(row);
    }
    return { items: visible.map(serializeIntegration) };
  });

  app.post("/", async (req, reply) => {
    const body = CreateBody.parse(req.body);
    const role = await getSpaceRole(app.prisma, body.groupId, req.userId);
    if (!roleAtLeast(role, "admin")) return reply.code(404).send({ error: "group_not_found" });

    const exists = await app.prisma.spaceIntegration.findUnique({
      where: { groupId_provider: { groupId: body.groupId, provider: body.provider } },
    });
    if (exists) return reply.code(409).send({ error: "integration_exists" });

    let baseUrl: string;
    try {
      baseUrl = normalizeBaseUrl(body.baseUrl);
      await fetchPepperExport(baseUrl, body.token);
    } catch (err) {
      return sendIntegrationError(reply, err);
    }

    const created = await app.prisma.spaceIntegration.create({
      data: {
        groupId: body.groupId,
        createdById: req.userId,
        provider: body.provider,
        baseUrl,
        tokenCipher: encryptSecret(body.token),
      },
    });
    return reply.code(201).send(serializeIntegration(await syncQuietly(created.id)));
  });

  app.patch("/:id", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const body = UpdateBody.parse(req.body);
    const integration = await loadWithRole(id, req.userId, "admin");
    if (!integration) return reply.code(404).send({ error: "not_found" });

    const data: Prisma.SpaceIntegrationUpdateInput = {};
    if (body.baseUrl !== undefined || body.token !== undefined) {
      try {
        const baseUrl = body.baseUrl ? normalizeBaseUrl(body.baseUrl) : integration.baseUrl;
        const token = body.token ?? decryptSecret(integration.tokenCipher);
        await fetchPepperExport(baseUrl, token);
        data.baseUrl = baseUrl;
        if (body.token) data.tokenCipher = encryptSecret(body.token);
      } catch (err) {
        return sendIntegrationError(reply, err);
      }
    }

    const settings = readSettings(integration);
    const targetIds = [
      ...Object.values(body.accountMap ?? {}),
      ...(body.fallbackAccountId ? [body.fallbackAccountId] : []),
    ];
    if (targetIds.length) {
      const valid = await app.prisma.account.count({
        where: { id: { in: targetIds }, groupId: integration.groupId, type: { not: "credit_card" } },
      });
      if (valid !== new Set(targetIds).size) {
        return reply.code(400).send({ error: "integration_account_invalid" });
      }
    }
    if (body.accountMap) settings.accountMap = { ...(settings.accountMap ?? {}), ...body.accountMap };
    if (body.fallbackAccountId !== undefined) {
      settings.fallbackAccountId = body.fallbackAccountId ?? undefined;
    }
    if (body.costMonths !== undefined) settings.costMonths = body.costMonths;
    data.settings = settings as Prisma.InputJsonValue;

    await app.prisma.spaceIntegration.update({ where: { id }, data });
    return serializeIntegration(await syncQuietly(id));
  });

  app.post("/:id/sync", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const integration = await loadWithRole(id, req.userId, "editor");
    if (!integration) return reply.code(404).send({ error: "not_found" });
    try {
      await syncIntegration(app, id);
    } catch (err) {
      if (err instanceof Error && err.message === "integration_sync_in_progress") {
        return reply.code(409).send({ error: err.message });
      }
      return sendIntegrationError(reply, err);
    }
    return serializeIntegration(await app.prisma.spaceIntegration.findUniqueOrThrow({ where: { id } }));
  });

  // Disconnecting keeps imported movements as ordinary, editable ones unless
  // purge=true, which removes those Metron still managed (and their balance).
  app.delete("/:id", async (req, reply) => {
    const { id } = IdParam.parse(req.params);
    const { purge } = DeleteQuery.parse(req.query);
    const integration = await loadWithRole(id, req.userId, "admin");
    if (!integration) return reply.code(404).send({ error: "not_found" });

    await app.prisma.$transaction(async (tx) => {
      if (purge === "true") {
        const rows = await tx.transaction.findMany({
          where: { integrationId: id, externalDetached: false },
          include: { account: { select: { id: true, currency: true, type: true } } },
        });
        for (const row of rows) {
          const delta = getBalanceDelta(
            {
              type: row.type,
              status: row.status,
              amountArs: row.amountArs.toString(),
              amountUsd: row.amountUsd.toString(),
            },
            { id: row.account.id, currency: row.account.currency as "ARS" | "USD", type: row.account.type }
          );
          await tx.transaction.delete({ where: { id: row.id } });
          await applyBalanceDelta(tx, row.account.id, delta?.negated() ?? null);
        }
      }
      await tx.spaceIntegration.delete({ where: { id } });
    });
    return reply.code(204).send();
  });
};

export default integrationRoutes;
