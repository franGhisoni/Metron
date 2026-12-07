import type { FastifyPluginAsync } from "fastify";
import { Prisma } from "@prisma/client";
import {
  CreateGroupBody,
  GroupIdParam,
  InviteGroupBody,
  InviteIdParam,
  MemberParam,
  UpdateGroupBody,
  UpdateMemberBody,
} from "./schemas.js";
import {
  accessibleGroupWhere,
  getSpaceRole,
  normalizeRole,
  roleAtLeast,
  type SpaceRole,
} from "./access.js";

export { accessibleGroupWhere };

const groupRoutes: FastifyPluginAsync = async (app) => {
  app.addHook("onRequest", app.authenticate);

  app.get("/", async (req) => {
    const rows = await app.prisma.transactionGroup.findMany({
      where: accessibleGroupWhere(req.userId),
      include: groupInclude,
      orderBy: [{ name: "asc" }],
    });
    return rows.map((group) => serializeGroup(group, req.userId));
  });

  app.get("/invites/pending", async (req) => {
    const user = await app.prisma.user.findUniqueOrThrow({
      where: { id: req.userId },
      select: { email: true },
    });
    const invites = await app.prisma.transactionGroupInvite.findMany({
      where: {
        email: user.email.toLowerCase(),
        status: "pending",
      },
      include: inviteInclude,
      orderBy: { createdAt: "desc" },
    });
    return invites.map(serializeInvite);
  });

  app.post("/", async (req, reply) => {
    const body = CreateGroupBody.parse(req.body);

    const duplicate = await app.prisma.transactionGroup.findFirst({
      where: {
        userId: req.userId,
        name: body.name,
      },
      select: { id: true },
    });
    if (duplicate) return reply.code(409).send({ error: "group_already_exists" });

    const created = await app.prisma.transactionGroup.create({
      data: {
        userId: req.userId,
        name: body.name,
        color: body.color,
        kind: body.kind ?? "other",
        members: {
          create: {
            userId: req.userId,
            role: "owner",
          },
        },
      },
      include: groupInclude,
    });
    return reply.code(201).send(serializeGroup(created, req.userId));
  });

  app.put("/:id", async (req, reply) => {
    const { id } = GroupIdParam.parse(req.params);
    const body = UpdateGroupBody.parse(req.body);

    const existing = await app.prisma.transactionGroup.findUnique({ where: { id } });
    const role = await getSpaceRole(app.prisma, id, req.userId);
    if (!existing || !role) return reply.code(404).send({ error: "not_found" });
    if (!roleAtLeast(role, "admin")) return reply.code(403).send({ error: "forbidden" });

    if (body.name) {
      const duplicate = await app.prisma.transactionGroup.findFirst({
        where: {
          userId: existing.userId,
          name: body.name,
          id: { not: id },
        },
        select: { id: true },
      });
      if (duplicate) return reply.code(409).send({ error: "group_already_exists" });
    }

    const updated = await app.prisma.transactionGroup.update({
      where: { id },
      data: body,
      include: groupInclude,
    });
    return reply.send(serializeGroup(updated, req.userId));
  });

  app.delete("/:id", async (req, reply) => {
    const { id } = GroupIdParam.parse(req.params);
    const existing = await app.prisma.transactionGroup.findFirst({
      where: { id, userId: req.userId },
      select: { id: true, _count: { select: { accounts: true } } },
    });
    if (!existing) return reply.code(404).send({ error: "not_found" });
    // Shared accounts hold other members' records: they must be moved or removed first.
    if (existing._count.accounts > 0) {
      return reply
        .code(409)
        .send({ error: "space_has_accounts", count: existing._count.accounts });
    }

    await app.prisma.transactionGroup.delete({ where: { id } });
    return reply.code(204).send();
  });

  app.post("/:id/invites", async (req, reply) => {
    const { id } = GroupIdParam.parse(req.params);
    const body = InviteGroupBody.parse(req.body);

    const role = await getSpaceRole(app.prisma, id, req.userId);
    if (!role) return reply.code(404).send({ error: "not_found" });
    if (!roleAtLeast(role, "admin")) return reply.code(403).send({ error: "forbidden" });

    const inviter = await app.prisma.user.findUniqueOrThrow({
      where: { id: req.userId },
      select: { email: true },
    });
    if (inviter.email.toLowerCase() === body.email) {
      return reply.code(400).send({ error: "cannot_invite_self" });
    }

    const invitedUser = await app.prisma.user.findUnique({
      where: { email: body.email },
      select: { id: true },
    });
    if (invitedUser) {
      const invitedRole = await getSpaceRole(app.prisma, id, invitedUser.id);
      if (invitedRole) return reply.code(409).send({ error: "already_member" });
    }

    const existingInvite = await app.prisma.transactionGroupInvite.findFirst({
      where: {
        groupId: id,
        email: body.email,
        status: "pending",
      },
      include: inviteInclude,
    });
    if (existingInvite) {
      // Re-inviting adjusts the offered role instead of creating a duplicate.
      const updated =
        existingInvite.role === body.role
          ? existingInvite
          : await app.prisma.transactionGroupInvite.update({
              where: { id: existingInvite.id },
              data: { role: body.role },
              include: inviteInclude,
            });
      return reply.code(200).send(serializeInvite(updated));
    }

    const invite = await app.prisma.transactionGroupInvite.create({
      data: {
        groupId: id,
        email: body.email,
        role: body.role,
        invitedById: req.userId,
      },
      include: inviteInclude,
    });
    return reply.code(201).send(serializeInvite(invite));
  });

  app.post("/invites/:inviteId/accept", async (req, reply) => {
    const { inviteId } = InviteIdParam.parse(req.params);
    const user = await app.prisma.user.findUniqueOrThrow({
      where: { id: req.userId },
      select: { id: true, email: true },
    });

    const invite = await app.prisma.transactionGroupInvite.findFirst({
      where: {
        id: inviteId,
        email: user.email.toLowerCase(),
        status: "pending",
      },
    });
    if (!invite) return reply.code(404).send({ error: "invite_not_found" });

    const offeredRole = normalizeRole(invite.role) ?? "editor";
    await app.prisma.$transaction([
      app.prisma.transactionGroupMember.upsert({
        where: {
          groupId_userId: {
            groupId: invite.groupId,
            userId: user.id,
          },
        },
        create: {
          groupId: invite.groupId,
          userId: user.id,
          role: offeredRole === "owner" ? "admin" : offeredRole,
        },
        update: {},
      }),
      app.prisma.transactionGroupInvite.update({
        where: { id: invite.id },
        data: {
          status: "accepted",
          acceptedAt: new Date(),
        },
      }),
    ]);

    const group = await app.prisma.transactionGroup.findUniqueOrThrow({
      where: { id: invite.groupId },
      include: groupInclude,
    });
    return reply.send(serializeGroup(group, req.userId));
  });

  app.delete("/invites/:inviteId", async (req, reply) => {
    const { inviteId } = InviteIdParam.parse(req.params);
    const user = await app.prisma.user.findUniqueOrThrow({
      where: { id: req.userId },
      select: { email: true },
    });

    const invite = await app.prisma.transactionGroupInvite.findUnique({
      where: { id: inviteId },
    });
    if (!invite || invite.status !== "pending") {
      return reply.code(404).send({ error: "invite_not_found" });
    }

    const role = await getSpaceRole(app.prisma, invite.groupId, req.userId);
    const canRevoke = roleAtLeast(role, "admin");
    const canDecline = invite.email === user.email.toLowerCase();
    if (!canRevoke && !canDecline) return reply.code(404).send({ error: "invite_not_found" });

    await app.prisma.transactionGroupInvite.update({
      where: { id: invite.id },
      data: {
        status: canDecline ? "declined" : "revoked",
        revokedAt: new Date(),
      },
    });
    return reply.code(204).send();
  });

  app.patch("/:id/members/:userId", async (req, reply) => {
    const { id, userId } = MemberParam.parse(req.params);
    const body = UpdateMemberBody.parse(req.body);

    const actorRole = await getSpaceRole(app.prisma, id, req.userId);
    if (!actorRole) return reply.code(404).send({ error: "not_found" });
    if (!roleAtLeast(actorRole, "admin")) return reply.code(403).send({ error: "forbidden" });

    const targetRole = await getSpaceRole(app.prisma, id, userId);
    if (!targetRole) return reply.code(404).send({ error: "member_not_found" });
    if (targetRole === "owner") return reply.code(400).send({ error: "cannot_change_owner" });
    if (userId === req.userId) return reply.code(400).send({ error: "cannot_change_own_role" });
    // Only the owner can promote to admin or demote another admin.
    if (actorRole !== "owner" && (body.role === "admin" || targetRole === "admin")) {
      return reply.code(403).send({ error: "forbidden" });
    }

    await app.prisma.transactionGroupMember.update({
      where: { groupId_userId: { groupId: id, userId } },
      data: { role: body.role },
    });
    const group = await app.prisma.transactionGroup.findUniqueOrThrow({
      where: { id },
      include: groupInclude,
    });
    return reply.send(serializeGroup(group, req.userId));
  });

  app.delete("/:id/members/:userId", async (req, reply) => {
    const { id, userId } = MemberParam.parse(req.params);

    const actorRole = await getSpaceRole(app.prisma, id, req.userId);
    if (!actorRole) return reply.code(404).send({ error: "not_found" });

    const targetRole = await getSpaceRole(app.prisma, id, userId);
    if (!targetRole) return reply.code(404).send({ error: "member_not_found" });
    if (targetRole === "owner") return reply.code(400).send({ error: "owner_cannot_leave" });

    const leaving = userId === req.userId;
    const canRemove =
      leaving ||
      actorRole === "owner" ||
      (actorRole === "admin" && !roleAtLeast(targetRole, "admin"));
    if (!canRemove) return reply.code(403).send({ error: "forbidden" });

    await app.prisma.transactionGroupMember.delete({
      where: { groupId_userId: { groupId: id, userId } },
    });
    return reply.code(204).send();
  });
};

export default groupRoutes;

const groupInclude = {
  user: { select: { id: true, email: true } },
  members: {
    include: {
      user: { select: { id: true, email: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
  invites: {
    where: { status: "pending" },
    include: {
      invitedBy: { select: { email: true } },
      group: {
        select: {
          id: true,
          name: true,
          color: true,
          kind: true,
          user: { select: { email: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" as const },
  },
  _count: { select: { accounts: true } },
};

const inviteInclude = {
  invitedBy: { select: { email: true } },
  group: {
    select: {
      id: true,
      name: true,
      color: true,
      kind: true,
      user: { select: { email: true } },
    },
  },
};

function serializeGroup(group: GroupWithRelations, viewerId: string) {
  const ownerMember = {
    userId: group.user.id,
    email: group.user.email,
    role: "owner" as SpaceRole,
    joinedAt: group.createdAt.toISOString(),
  };
  const members = [
    ownerMember,
    ...group.members
      .filter((member) => member.userId !== group.userId)
      .map((member) => ({
        userId: member.userId,
        email: member.user.email,
        role: normalizeRole(member.role) ?? "viewer",
        joinedAt: member.createdAt.toISOString(),
      })),
  ];
  const role = members.find((member) => member.userId === viewerId)?.role ?? "viewer";
  const canManage = roleAtLeast(role, "admin");

  return {
    id: group.id,
    userId: group.userId,
    ownerEmail: group.user.email,
    name: group.name,
    color: group.color,
    kind: group.kind,
    createdAt: group.createdAt.toISOString(),
    updatedAt: group.updatedAt.toISOString(),
    role,
    canWrite: roleAtLeast(role, "editor"),
    canManage,
    accountCount: group._count.accounts,
    members,
    // Pending invitations reveal invitee emails: only managers see them.
    pendingInvites: canManage ? group.invites.map(serializeInvite) : [],
  };
}

function serializeInvite(invite: InviteWithRelations) {
  return {
    id: invite.id,
    groupId: invite.groupId,
    groupName: invite.group.name,
    groupColor: invite.group.color,
    groupKind: invite.group.kind,
    ownerEmail: invite.group.user.email,
    email: invite.email,
    role: normalizeRole(invite.role) ?? "editor",
    invitedByEmail: invite.invitedBy.email,
    status: invite.status,
    createdAt: invite.createdAt.toISOString(),
  };
}

type GroupWithRelations = Prisma.TransactionGroupGetPayload<{
  include: typeof groupInclude;
}>;

type InviteWithRelations = Prisma.TransactionGroupInviteGetPayload<{
  include: typeof inviteInclude;
}>;
