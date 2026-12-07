import type { FastifyInstance } from "fastify";
import { syncIntegration } from "./sync.js";

const EVERY_MS = 30 * 60 * 1000;

export const startIntegrationSyncJob = (app: FastifyInstance) => {
  const run = async () => {
    const integrations = await app.prisma.spaceIntegration.findMany({ select: { id: true } });
    for (const { id } of integrations) {
      try {
        const result = await syncIntegration(app, id);
        app.log.info({ integrationId: id, ...result, accounts: undefined }, "integration synced");
      } catch (err) {
        app.log.warn({ err, integrationId: id }, "integration sync failed");
      }
    }
  };
  // First pass shortly after boot, then every half hour.
  const first = setTimeout(() => void run().catch(() => undefined), 60_000);
  const handle = setInterval(() => void run().catch(() => undefined), EVERY_MS);
  app.addHook("onClose", async () => {
    clearTimeout(first);
    clearInterval(handle);
  });
};
