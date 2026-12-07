import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";

const testUrl = process.env.METRON_TEST_DATABASE_URL;
// Never run integration fixtures against a normal development/production database.
if (testUrl) {
  const parsed = new URL(testUrl);
  assert.ok(["localhost", "127.0.0.1"].includes(parsed.hostname) && parsed.pathname.endsWith("_test"), "Use a dedicated local *_test database");
  process.env.DATABASE_URL = testUrl;
}
process.env.DATABASE_URL ??= "postgresql://test:test@localhost/metron_test";
process.env.REDIS_URL ??= "redis://localhost:6379";
for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "COOKIE_SECRET"]) process.env[key] ??= "test-secret-for-goal-planning";
const { default: routes } = await import("../dist/modules/goals/routes.js");
const { default: errorHandler } = await import("../dist/plugins/errorHandler.js");
const { default: transactionRoutes } = await import("../dist/modules/transactions/routes.js");

test("goal persistence, ownership, concurrent check-ins and mixed currency budgets", { skip: !testUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const user = await prisma.user.create({ data: { email: `goal-test-${Date.now()}@example.test`, passwordHash: "test" } });
  const stranger = await prisma.user.create({ data: { email: `other-goal-test-${Date.now()}@example.test`, passwordHash: "test" } });
  const app = Fastify();
  app.decorate("prisma", prisma);
  app.decorate("redis", { get: async () => JSON.stringify({ rate: "1000" }) });
  app.decorate("authenticate", async (req, reply) => {
    if (!req.headers.authorization) return reply.code(401).send();
    req.userId = req.headers.authorization === "owner" ? user.id : stranger.id;
  });
  await app.register(errorHandler);
  await app.register(routes, { prefix: "/api/goals" });
  await app.register(transactionRoutes, { prefix: "/api/transactions" });
  const call = (method, url, payload, authorization = "owner") => app.inject({ method, url, payload, headers: { authorization } });
  try {
    assert.equal((await app.inject({ method: "GET", url: "/api/goals" })).statusCode, 401);
    const created = await call("POST", "/api/goals", { name: "Viaje", targetAmount: "1000", currency: "USD", currentAmount: "100", monthlyContribution: "50", annualReturnPct: "0", status: "active" });
    assert.equal(created.statusCode, 201);
    const id = created.json().id;
    assert.equal(created.json().initialAmount, "100");
    assert.equal((await call("PUT", `/api/goals/${id}/check-in`, { balance: "200" }, "stranger")).statusCode, 404);
    const first = await call("PUT", `/api/goals/${id}/check-in`, { balance: "200" });
    assert.equal(first.statusCode, 200);
    const benchmark = first.json().plan.expectedThisMonth;
    await call("PUT", `/api/goals/${id}/check-in`, { balance: "220" });
    assert.equal(await prisma.goalCheckIn.count({ where: { goalId: id } }), 1);
    assert.equal((await prisma.savingsGoal.findUnique({ where: { id } })).currentAmount.toString(), "220");
    const changed = await call("PUT", `/api/goals/${id}`, { monthlyContribution: "80" });
    assert.equal(changed.statusCode, 200);
    assert.equal(changed.json().initialAmount, "220");
    assert.equal(changed.json().plan.expectedThisMonth, benchmark);
    assert.equal((await call("PUT", `/api/goals/${id}`, { currency: "ARS" })).statusCode, 400);
    assert.equal((await call("PUT", `/api/goals/${id}`, { currentAmount: "999" })).statusCode, 400);
    assert.equal((await call("PUT", `/api/goals/${id}/check-in`, { balance: "-1" })).statusCode, 400);
    const concurrent = await Promise.all([call("PUT", `/api/goals/${id}/check-in`, { balance: "240" }), call("PUT", `/api/goals/${id}/check-in`, { balance: "260" })]);
    assert.ok(concurrent.every((r) => r.statusCode === 200));
    const stored = await prisma.savingsGoal.findUnique({ where: { id }, include: { checkIns: true } });
    assert.equal(stored.currentAmount.toString(), stored.checkIns[0].balance.toString());
    assert.equal(stored.checkIns.length, 1);
    assert.equal(stored.checkIns[0].plannedBalance.toString(), benchmark);
    await call("POST", "/api/goals", { name: "ARS", currency: "ARS", targetAmount: "1000000", monthlyContribution: "20000", status: "active" });
    await call("POST", "/api/goals", { name: "Pausada", currency: "ARS", targetAmount: "1000000", monthlyContribution: "999999", status: "paused" });
    const finances = (await call("GET", "/api/goals/finances")).json();
    assert.deepEqual(finances.committed, { ars: "100000.00", usd: "100.00" });
    assert.equal(finances.activeGoalCount, 2);
    const account = await prisma.account.create({ data: { userId: user.id, name: "Prueba", currency: "ARS", type: "checking" } });
    for (const [status, description] of [["paid", "Sueldo mensual"], ["pending", "Sueldo pendiente"], ["paid", "Otro ingreso"]]) {
      await prisma.transaction.create({ data: { userId: user.id, accountId: account.id, type: "income", currency: "ARS", status, description,
        transactionDate: new Date(), amountArs: "1000", amountUsd: "1", exchangeRate: "1000" } });
    }
    const search = await call("GET", "/api/transactions?search=SUELDO&status=paid");
    assert.equal(search.statusCode, 200);
    assert.equal(search.json().items.length, 1);
    assert.equal(search.json().items[0].description, "Sueldo mensual");
    assert.equal((await call("GET", "/api/transactions?search=SUELDO&status=paid", undefined, "stranger")).json().items.length, 0);
    assert.equal((await call("GET", "/api/goals", undefined, "stranger")).json().length, 0);
    assert.equal((await call("DELETE", `/api/goals/${id}`, undefined, "stranger")).statusCode, 404);
    assert.equal((await call("DELETE", `/api/goals/${id}`)).statusCode, 204);
    assert.equal(await prisma.goalCheckIn.count({ where: { goalId: id } }), 0);
  } finally {
    await app.close();
    await prisma.transaction.deleteMany({ where: { userId: { in: [user.id, stranger.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, stranger.id] } } });
    await prisma.$disconnect();
  }
});
