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
for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "COOKIE_SECRET"]) process.env[key] ??= "test-secret-for-spaces";
const { default: errorHandler } = await import("../dist/plugins/errorHandler.js");
const { default: groupRoutes } = await import("../dist/modules/groups/routes.js");
const { default: accountRoutes } = await import("../dist/modules/accounts/routes.js");
const { default: transactionRoutes } = await import("../dist/modules/transactions/routes.js");
const { default: categoryRoutes } = await import("../dist/modules/categories/routes.js");

test("spaces: roles, shared accounts and scoped panels", { skip: !testUrl }, async () => {
  const prisma = new PrismaClient({ datasources: { db: { url: testUrl } } });
  const stamp = Date.now();
  const mk = (name) => prisma.user.create({ data: { email: `${name}-${stamp}@example.test`, passwordHash: "test" } });
  const users = { owner: await mk("owner"), flor: await mk("flor"), viewer: await mk("viewer"), stranger: await mk("stranger") };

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
  await app.register(categoryRoutes, { prefix: "/api/categories" });
  const call = (who, method, url, payload) => app.inject({ method, url, payload, headers: { authorization: who } });
  const expense = (accountId, amount, extra = {}) => ({
    accountId, type: "expense", amount, currency: "ARS", exchangeRate: "1000",
    transactionDate: new Date().toISOString(), status: "paid", ...extra,
  });

  try {
    // Space + invitations with roles.
    const space = (await call("owner", "POST", "/api/groups", { name: "Hogar", color: "#14b8a6", kind: "household" })).json();
    assert.equal(space.role, "owner");
    assert.equal(space.kind, "household");
    const inviteFlor = await call("owner", "POST", `/api/groups/${space.id}/invites`, { email: users.flor.email, role: "editor" });
    assert.equal(inviteFlor.statusCode, 201);
    assert.equal(inviteFlor.json().role, "editor");
    const inviteViewer = await call("owner", "POST", `/api/groups/${space.id}/invites`, { email: users.viewer.email, role: "viewer" });
    assert.equal((await call("flor", "POST", `/api/groups/invites/${inviteFlor.json().id}/accept`)).statusCode, 200);
    const accepted = await call("viewer", "POST", `/api/groups/invites/${inviteViewer.json().id}/accept`);
    assert.equal(accepted.json().role, "viewer");
    assert.deepEqual(accepted.json().pendingInvites, [], "viewers do not see invitee emails");
    // Viewers and editors cannot invite.
    assert.equal((await call("flor", "POST", `/api/groups/${space.id}/invites`, { email: "x@example.test" })).statusCode, 403);

    // Shared account: only admins create it, members see it, viewers cannot write.
    assert.equal((await call("flor", "POST", "/api/accounts", { name: "Conjunta", type: "checking", currency: "ARS", groupId: space.id })).statusCode, 403);
    const shared = (await call("owner", "POST", "/api/accounts", { name: "Conjunta", type: "checking", currency: "ARS", balance: "0", groupId: space.id })).json();
    const florAccounts = (await call("flor", "GET", "/api/accounts")).json();
    const sharedForFlor = florAccounts.find((a) => a.id === shared.id);
    assert.ok(sharedForFlor && sharedForFlor.canWrite && !sharedForFlor.canManage);
    const sharedForViewer = (await call("viewer", "GET", "/api/accounts")).json().find((a) => a.id === shared.id);
    assert.ok(sharedForViewer && !sharedForViewer.canWrite);
    assert.equal((await call("stranger", "GET", "/api/accounts")).json().some((a) => a.id === shared.id), false);

    // Editor records on the shared account: auto-linked to the space.
    const florTx = await call("flor", "POST", "/api/transactions", expense(shared.id, "5000", { description: "Super" }));
    assert.equal(florTx.statusCode, 201);
    assert.deepEqual(florTx.json().groupIds, [space.id]);
    assert.equal(florTx.json().userId, users.flor.id);
    assert.equal((await call("viewer", "POST", "/api/transactions", expense(shared.id, "1"))).statusCode, 404);

    // Owner pays something from a personal account and tags it into the space.
    const personal = (await call("owner", "POST", "/api/accounts", { name: "Galicia", type: "checking", currency: "ARS", balance: "100000" })).json();
    const tagged = await call("owner", "POST", "/api/transactions", expense(personal.id, "3000", { groupIds: [space.id] }));
    assert.equal(tagged.statusCode, 201);
    // A viewer cannot tag its own personal movements into the space.
    const viewerAcc = (await call("viewer", "POST", "/api/accounts", { name: "Mia", type: "cash", currency: "ARS" })).json();
    assert.equal((await call("viewer", "POST", "/api/transactions", expense(viewerAcc.id, "10", { groupIds: [space.id] }))).statusCode, 404);

    // Space panel: viewer sees both movements; personal panels stay separate.
    const spaceList = (await call("viewer", "GET", `/api/transactions?groupIds=${space.id}`)).json().items;
    assert.equal(spaceList.length, 2);
    const ownerPersonal = (await call("owner", "GET", "/api/transactions")).json().items;
    assert.deepEqual(ownerPersonal.map((t) => t.id), [tagged.json().id], "shared-account movements are not personal");
    assert.equal((await call("flor", "GET", "/api/transactions")).json().items.length, 0);
    const now = new Date();
    const summary = (await call("viewer", "GET", `/api/transactions/summary?year=${now.getUTCFullYear()}&month=${now.getUTCMonth() + 1}&groupIds=${space.id}`)).json();
    assert.equal(summary.expense.ars, "8000");
    assert.equal((await call("stranger", "GET", `/api/transactions?groupIds=${space.id}`)).json().items.length, 0);

    // Categories of members are visible in the space scope.
    const cat = await prisma.category.create({ data: { userId: users.flor.id, name: "Super", type: "expense", color: "#22c55e", icon: "cart" } });
    const scoped = (await call("viewer", "GET", `/api/categories?groupId=${space.id}`)).json();
    assert.ok(scoped.some((c) => c.id === cat.id));
    assert.equal((await call("stranger", "GET", `/api/categories?groupId=${space.id}`)).json().some((c) => c.id === cat.id), false);

    // Edit rights: the editor edits own movement, not the owner's; admins edit any.
    const florId = florTx.json().id;
    assert.equal((await call("flor", "PUT", `/api/transactions/${florId}`, { amount: "6000" })).statusCode, 200);
    assert.equal((await call("flor", "PUT", `/api/transactions/${tagged.json().id}`, { amount: "1" })).statusCode, 404);
    assert.equal((await call("viewer", "DELETE", `/api/transactions/${florId}`)).statusCode, 404);
    assert.equal((await call("owner", "PUT", `/api/transactions/${florId}`, { description: "Super semanal" })).statusCode, 200);
    assert.equal((await prisma.account.findUnique({ where: { id: shared.id } })).balance.toString(), "-6000");

    // Roles: promote viewer, then the owner cannot be removed; members can leave.
    const promoted = await call("owner", "PATCH", `/api/groups/${space.id}/members/${users.viewer.id}`, { role: "editor" });
    assert.equal(promoted.json().members.find((m) => m.userId === users.viewer.id).role, "editor");
    assert.equal((await call("flor", "PATCH", `/api/groups/${space.id}/members/${users.viewer.id}`, { role: "admin" })).statusCode, 403);
    assert.equal((await call("owner", "DELETE", `/api/groups/${space.id}/members/${users.owner.id}`)).statusCode, 400);
    assert.equal((await call("viewer", "DELETE", `/api/groups/${space.id}/members/${users.viewer.id}`)).statusCode, 204);
    assert.equal((await call("viewer", "GET", "/api/accounts")).json().some((a) => a.id === shared.id), false);

    // A space with shared accounts cannot be deleted.
    assert.equal((await call("owner", "DELETE", `/api/groups/${space.id}`)).statusCode, 409);
    assert.equal((await call("owner", "DELETE", `/api/transactions/${florId}`)).statusCode, 204);
    assert.equal((await prisma.account.findUnique({ where: { id: shared.id } })).balance.toString(), "0");
  } finally {
    await app.close();
    await prisma.user.deleteMany({ where: { email: { endsWith: `-${stamp}@example.test` } } });
    await prisma.$disconnect();
  }
});
