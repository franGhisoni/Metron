import assert from "node:assert/strict";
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
for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "COOKIE_SECRET"]) process.env[key] ??= "test-secret-for-budgets";
const { default: errorHandler } = await import("../dist/plugins/errorHandler.js");
const { default: groupRoutes } = await import("../dist/modules/groups/routes.js");
const { default: accountRoutes } = await import("../dist/modules/accounts/routes.js");
const { default: transactionRoutes } = await import("../dist/modules/transactions/routes.js");
const { default: budgetRoutes } = await import("../dist/modules/budgets/routes.js");

const now = new Date();
const Y = now.getUTCFullYear();
const M = now.getUTCMonth(); // 0-based
const day = (monthOffset, d) => new Date(Date.UTC(Y, M + monthOffset, d, 12)).toISOString();

test("budgets and calendar", { skip: !testUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = Date.now();
  const mk = (name) => prisma.user.create({ data: { email: `${name}-${stamp}@example.test`, passwordHash: "test" } });
  const users = { owner: await mk("bud-owner"), editor: await mk("bud-editor"), viewer: await mk("bud-viewer") };
  const cat = (user, name) => prisma.category.create({ data: { userId: user.id, name, type: "expense", color: "#f00", icon: "🛒" } });
  const ownerSuper = await cat(users.owner, "Supermercado");
  const ownerOcio = await cat(users.owner, "Ocio");
  const editorSuper = await cat(users.editor, "  supermercado ");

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
  await app.register(budgetRoutes, { prefix: "/api/budgets" });
  const call = (who, method, url, payload) => app.inject({ method, url, payload, headers: { authorization: who } });
  const expense = (who, accountId, categoryId, amount, transactionDate, extra = {}) =>
    call(who, "POST", "/api/transactions", {
      accountId, categoryId, type: "expense", amount, currency: "ARS", transactionDate, status: "paid", exchangeRate: "1000", ...extra,
    });

  try {
    // ---- Personal budget
    const wallet = (await call("owner", "POST", "/api/accounts", { name: "Billetera", type: "cash", currency: "ARS" })).json();
    for (const [offset, amount] of [[-1, "30000"], [-2, "60000"], [-3, "30000"]]) {
      assert.equal((await expense("owner", wallet.id, ownerSuper.id, amount, day(offset, 10))).statusCode, 201);
    }
    await expense("owner", wallet.id, ownerSuper.id, "20000", day(0, 1));
    await expense("owner", wallet.id, ownerSuper.id, "5000", day(0, 2), { status: "pending" });
    await expense("owner", wallet.id, ownerOcio.id, "7000", day(0, 1));

    assert.equal((await call("owner", "PUT", "/api/budgets", { categoryId: ownerSuper.id, amount: "50000" })).statusCode, 201);
    // Same category name again updates instead of duplicating.
    assert.equal((await call("owner", "PUT", "/api/budgets", { categoryId: ownerSuper.id, amount: "45000" })).statusCode, 200);

    const personal = (await call("owner", "GET", `/api/budgets?year=${Y}&month=${M + 1}`)).json();
    assert.equal(personal.canEdit, true);
    assert.equal(personal.items.length, 1);
    const sup = personal.items[0];
    assert.equal(sup.amount, "45000");
    assert.equal(sup.spent.ars, "20000");
    assert.equal(sup.committed.ars, "5000");
    assert.equal(sup.average.ars, "40000", "3-month average of 30k, 60k, 30k");
    assert.deepEqual(personal.unbudgeted.map((u) => u.categoryName), ["Ocio"]);

    // Another user's category is not accepted; nor does another user see this budget.
    assert.equal((await call("editor", "PUT", "/api/budgets", { categoryId: ownerOcio.id, amount: "1" })).statusCode, 404);
    assert.equal((await call("editor", "GET", `/api/budgets?year=${Y}&month=${M + 1}`)).json().items.length, 0);
    assert.equal((await call("editor", "DELETE", `/api/budgets/${sup.id}`)).statusCode, 404);

    // ---- Space budget: members' categories match by name
    const space = (await call("owner", "POST", "/api/groups", { name: "Hogar", color: "#10b981", kind: "household" })).json();
    for (const [who, role] of [["editor", "editor"], ["viewer", "viewer"]]) {
      const invite = (await call("owner", "POST", `/api/groups/${space.id}/invites`, { email: users[who].email, role })).json();
      assert.equal((await call(who, "POST", `/api/groups/invites/${invite.id}/accept`)).statusCode, 200);
    }
    const shared = (await call("owner", "POST", "/api/accounts", { name: "Cuenta Hogar", type: "checking", currency: "ARS", groupId: space.id })).json();
    await expense("owner", shared.id, ownerSuper.id, "10000", day(0, 1));
    await expense("editor", shared.id, editorSuper.id, "15000", day(0, 1));

    assert.equal((await call("editor", "PUT", "/api/budgets", { categoryId: editorSuper.id, amount: "1", groupId: space.id })).statusCode, 403);
    assert.equal((await call("owner", "PUT", "/api/budgets", { categoryId: ownerSuper.id, amount: "100", currency: "USD", groupId: space.id })).statusCode, 201);
    const hogar = (await call("viewer", "GET", `/api/budgets?year=${Y}&month=${M + 1}&groupIds=${space.id}`)).json();
    assert.equal(hogar.canEdit, false);
    assert.equal(hogar.items.length, 1);
    assert.equal(hogar.items[0].spent.ars, "25000", "both members' Supermercado count");
    assert.equal(hogar.items[0].spent.usd, "25");
    // Personal budget stays apart from the space's.
    assert.equal((await call("owner", "GET", `/api/budgets?year=${Y}&month=${M + 1}`)).json().items[0].spent.ars, "20000");

    // ---- Calendar
    const card = (await call("owner", "POST", "/api/accounts", {
      name: "Visa", type: "credit_card", currency: "ARS", closingDay: 5, dueDay: 15, dueMonthOffset: 0, creditLimit: "1000000",
    })).json();
    assert.ok(card.id, JSON.stringify(card));
    await expense("owner", card.id, ownerOcio.id, "8000", day(0, 3));
    await call("owner", "POST", "/api/transactions", {
      accountId: wallet.id, categoryId: ownerOcio.id, type: "expense", amount: "999", currency: "ARS",
      transactionDate: day(0, 20), status: "scheduled", isRecurring: true, recurringRule: "monthly", exchangeRate: "1000",
    });

    const from = new Date(Date.UTC(Y, M, 1)).toISOString();
    const to = new Date(Date.UTC(Y, M + 2, 0, 23, 59, 59)).toISOString();
    const cal = (await call("owner", "GET", `/api/transactions/calendar?from=${from}&to=${to}`)).json();
    assert.ok(cal.items.some((t) => t.amountArs === "5000" && t.status === "pending"));
    assert.ok(cal.items.every((t) => !t.groupIds.includes(space.id)), "personal calendar leaves the space out");
    const virtual = cal.items.filter((t) => t.id.startsWith("forecast:"));
    assert.ok(virtual.length >= 1 && virtual.every((t) => t.amountArs === "999"), "next month's occurrence is forecast");
    const due = cal.cards.find((c) => c.dueDate.startsWith(day(0, 15).slice(0, 10)));
    assert.ok(due, "card due date this month");
    assert.equal(due.statement.ars, "8000", "charges up to the close on the 5th");
    assert.equal((await call("owner", "GET", `/api/transactions/calendar?from=${from}&to=${new Date(Date.UTC(Y, M + 4, 1)).toISOString()}`)).statusCode, 400);
    const hogarCal = (await call("viewer", "GET", `/api/transactions/calendar?from=${from}&to=${to}&groupIds=${space.id}`)).json();
    assert.equal(hogarCal.items.length, 2);
    assert.equal(hogarCal.cards.length, 0);
  } finally {
    await app.close();
    await prisma.user.deleteMany({ where: { id: { in: Object.values(users).map((u) => u.id) } } }).catch(() => {});
    await prisma.$disconnect();
  }
});
