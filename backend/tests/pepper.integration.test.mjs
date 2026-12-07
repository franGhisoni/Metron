import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";

const testUrl = process.env.METRON_TEST_DATABASE_URL;
if (testUrl) {
  const parsed = new URL(testUrl);
  assert.ok(["localhost", "127.0.0.1"].includes(parsed.hostname) && parsed.pathname.endsWith("_test"), "Use a dedicated local *_test database");
  process.env.DATABASE_URL = testUrl;
}
process.env.DATABASE_URL ??= "postgresql://test:test@localhost/metron_test";
process.env.REDIS_URL ??= "redis://localhost:6379";
for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "COOKIE_SECRET"]) process.env[key] ??= "test-secret-for-pepper";
const { default: errorHandler } = await import("../dist/plugins/errorHandler.js");
const { default: groupRoutes } = await import("../dist/modules/groups/routes.js");
const { default: accountRoutes } = await import("../dist/modules/accounts/routes.js");
const { default: transactionRoutes } = await import("../dist/modules/transactions/routes.js");
const { default: integrationRoutes } = await import("../dist/modules/integrations/routes.js");

const TOKEN = "pepper-export-token-for-tests-0123456789";

/** Minimal stand-in for Pepper's /api/export/metron. */
const startFakePepper = async (state) => {
  const server = createServer((req, res) => {
    if (req.url !== "/api/export/metron") return res.writeHead(404).end();
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return res.writeHead(401).end();
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), ...state }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
};

const payment = (id, extra) => ({
  id, status: "paid", kind: "INSTALLMENT", concept: "Cuota 1/2", period: null,
  dueDate: "2026-11-01T12:00:00.000Z", paidAt: "2026-11-03T12:00:00.000Z",
  amount: "1000", currency: "USD", fxRate: "1200", accountId: "pa-usd",
  project: { id: "p1", name: "Web Eterna", stage: "IN_PROGRESS" }, client: "Eterna", ...extra,
});

test("pepper integration: mirrors cobros and monthly costs into a business space", { skip: !testUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = Date.now();
  const mk = (name) => prisma.user.create({ data: { email: `${name}-${stamp}@example.test`, passwordHash: "test" } });
  const users = { owner: await mk("pep-owner"), editor: await mk("pep-editor") };

  const state = {
    accounts: [
      { id: "pa-usd", name: "Galicia USD", kind: "BANK", currency: "USD", active: true },
      { id: "pa-btc", name: "Ledger", kind: "CRYPTO", currency: "BTC", active: true },
    ],
    payments: [
      payment("pay-1"),
      payment("pay-2", { status: "pending", paidAt: null, accountId: null, fxRate: null, concept: "Cuota 2/2", dueDate: "2027-01-10T12:00:00.000Z" }),
      payment("pay-btc", { currency: "BTC", accountId: "pa-btc", amount: "0.01" }),
    ],
    costs: [
      { id: "c-host", name: "Hosting", amount: "20", currency: "USD", recurrence: "MONTHLY", notes: null, source: { type: "product", name: "Pepper" }, active: true },
      { id: "c-setup", name: "Dominio", amount: "15", currency: "USD", recurrence: "ONE_TIME", notes: null, source: { type: "project", name: "Web Eterna" }, active: true },
      { id: "c-lost", name: "API", amount: "5", currency: "USD", recurrence: "MONTHLY", notes: null, source: { type: "project", name: "Perdido" }, active: false },
    ],
  };
  const pepper = await startFakePepper(state);

  const app = Fastify();
  app.decorate("prisma", prisma);
  app.decorate("redis", { get: async () => JSON.stringify({ rate: "1000" }) });
  app.decorate("authenticate", async (req, reply) => {
    const who = users[req.headers.authorization];
    if (!who) return reply.code(401).send();
    req.userId = who.id;
  });
  await app.register(errorHandler);
  await app.register(groupRoutes, { prefix: "/api/groups" });
  await app.register(accountRoutes, { prefix: "/api/accounts" });
  await app.register(transactionRoutes, { prefix: "/api/transactions" });
  await app.register(integrationRoutes, { prefix: "/api/integrations" });
  const call = (who, method, url, payload) => app.inject({ method, url, payload, headers: { authorization: who } });

  try {
    const space = (await call("owner", "POST", "/api/groups", { name: "Sodium", color: "#6366f1", kind: "business" })).json();
    const invite = (await call("owner", "POST", `/api/groups/${space.id}/invites`, { email: users.editor.email, role: "editor" })).json();
    await call("editor", "POST", `/api/groups/invites/${invite.id}/accept`);

    // Only admins connect; a wrong token is rejected before anything is stored.
    const connectBody = { groupId: space.id, provider: "pepper", baseUrl: pepper.url, token: TOKEN };
    assert.equal((await call("editor", "POST", "/api/integrations", connectBody)).statusCode, 404);
    const bad = await call("owner", "POST", "/api/integrations", { ...connectBody, token: "x".repeat(30) });
    assert.equal(bad.statusCode, 502);
    assert.equal(bad.json().error, "integration_unauthorized");

    const connected = await call("owner", "POST", "/api/integrations", connectBody);
    assert.equal(connected.statusCode, 201);
    const integration = connected.json();
    assert.equal(integration.lastError, null);
    assert.equal(integration.lastResult.created, 2 + 3, "two cobros + three cost months");
    assert.equal(integration.lastResult.skippedCurrency, 1);
    assert.equal(integration.lastResult.costs.oneTimeIgnored, 1);
    assert.equal(integration.lastResult.costs.inactiveIgnored, 1);
    assert.equal((await call("owner", "POST", "/api/integrations", connectBody)).statusCode, 409);

    // Mirror account in the space holds the paid cobro (1000 USD at Pepper's rate).
    const accounts = (await call("editor", "GET", "/api/accounts")).json().filter((a) => a.groupId === space.id);
    const usd = accounts.find((a) => a.name === "Galicia USD");
    assert.ok(usd, "Pepper account mirrored as a shared account");
    assert.equal(Number(usd.balance), 1000);

    const list = () => call("editor", "GET", `/api/transactions?groupIds=${space.id}&limit=50`).then((r) => r.json().items);
    let items = await list();
    const paid = items.find((t) => t.external?.kind === "payment" && t.status === "paid");
    assert.equal(paid.exchangeRate, "1200");
    assert.equal(paid.amountArs, "1200000");
    assert.equal(paid.external.readOnly, true);
    assert.equal(items.filter((t) => t.external?.kind === "cost").every((t) => t.status === "scheduled"), true);

    // Idempotent: a second sync changes nothing.
    const again = (await call("editor", "POST", `/api/integrations/${integration.id}/sync`)).json();
    assert.deepEqual([again.lastResult.created, again.lastResult.updated, again.lastResult.deleted], [0, 0, 0]);

    // Cobros are read-only (category aside); cost expectations become the user's when edited.
    assert.equal((await call("owner", "PUT", `/api/transactions/${paid.id}`, { amount: "1" })).json().error, "managed_by_integration");
    assert.equal((await call("owner", "DELETE", `/api/transactions/${paid.id}`)).statusCode, 409);
    const [costA, costB] = items.filter((t) => t.external?.kind === "cost").sort((a, b) => a.transactionDate.localeCompare(b.transactionDate));
    const confirmed = await call("owner", "PUT", `/api/transactions/${costA.id}`, { status: "paid", amount: "22" });
    assert.equal(confirmed.statusCode, 200);
    assert.equal(confirmed.json().external.detached, true);
    assert.equal((await call("owner", "DELETE", `/api/transactions/${costB.id}`)).statusCode, 204);

    // Pepper changes: the pending cobro gets paid into the USD account, pay-1 is deleted.
    state.payments = [
      payment("pay-2", { concept: "Cuota 2/2", paidAt: "2026-12-05T12:00:00.000Z", amount: "500", fxRate: "1250" }),
    ];
    const synced = (await call("owner", "POST", `/api/integrations/${integration.id}/sync`)).json();
    assert.equal(synced.lastResult.created, 0, "skipped cost month is not recreated");
    assert.equal(synced.lastResult.updated, 1);
    assert.equal(synced.lastResult.deleted, 1);
    const usdAfter = (await call("owner", "GET", "/api/accounts")).json().find((a) => a.id === usd.id);
    assert.equal(Number(usdAfter.balance), 500 - 22, "pay-1 removed, pay-2 landed, confirmed cost paid");
    items = await list();
    assert.ok(items.some((t) => t.id === costA.id && t.status === "paid"), "confirmed cost survives syncs");

    // Disconnect with purge removes what Metron still managed, keeps confirmed rows.
    assert.equal((await call("owner", "DELETE", `/api/integrations/${integration.id}?purge=true`)).statusCode, 204);
    items = await list();
    assert.deepEqual(items.map((t) => t.id), [costA.id]);
    const usdFinal = (await call("owner", "GET", "/api/accounts")).json().find((a) => a.id === usd.id);
    assert.equal(Number(usdFinal.balance), -22);
  } finally {
    await app.close();
    pepper.server.close();
    const spaces = await prisma.transactionGroup.findMany({ where: { userId: users.owner.id }, select: { id: true } });
    await prisma.transaction.deleteMany({ where: { userId: { in: Object.values(users).map((u) => u.id) } } });
    await prisma.account.deleteMany({ where: { groupId: { in: spaces.map((s) => s.id) } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(users).map((u) => u.id) } } });
    await prisma.$disconnect();
  }
});
