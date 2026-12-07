import type { Prisma, PrismaClient } from "@prisma/client";

// A "space" (UI name) is a TransactionGroup with members and, optionally,
// shared accounts. Personal data is everything on accounts with groupId = null.
export const SPACE_ROLES = ["viewer", "editor", "admin", "owner"] as const;
export type SpaceRole = (typeof SPACE_ROLES)[number];
export const INVITABLE_ROLES = ["viewer", "editor", "admin"] as const;

const RANK: Record<SpaceRole, number> = { viewer: 1, editor: 2, admin: 3, owner: 4 };

export const normalizeRole = (role: string | null | undefined): SpaceRole | null => {
  if (!role) return null;
  if (role === "member") return "editor";
  return (SPACE_ROLES as readonly string[]).includes(role) ? (role as SpaceRole) : null;
};

export const roleAtLeast = (role: SpaceRole | null, min: SpaceRole) =>
  role !== null && RANK[role] >= RANK[min];

type Db = PrismaClient | Prisma.TransactionClient;

export const accessibleGroupWhere = (userId: string): Prisma.TransactionGroupWhereInput => ({
  OR: [{ userId }, { members: { some: { userId } } }],
});

export const getSpaceRole = async (
  db: Db,
  groupId: string,
  userId: string
): Promise<SpaceRole | null> => {
  const group = await db.transactionGroup.findUnique({
    where: { id: groupId },
    select: { userId: true, members: { where: { userId }, select: { role: true } } },
  });
  if (!group) return null;
  if (group.userId === userId) return "owner";
  return normalizeRole(group.members[0]?.role);
};

/** Roles of the viewer in many groups at once; missing ids mean no access. */
export const getSpaceRoles = async (db: Db, groupIds: string[], userId: string) => {
  const roles = new Map<string, SpaceRole>();
  if (!groupIds.length) return roles;
  const groups = await db.transactionGroup.findMany({
    where: { id: { in: groupIds } },
    select: { id: true, userId: true, members: { where: { userId }, select: { role: true } } },
  });
  for (const group of groups) {
    const role = group.userId === userId ? "owner" : normalizeRole(group.members[0]?.role);
    if (role) roles.set(group.id, role);
  }
  return roles;
};

export const allGroupsAtLeast = async (
  db: Db,
  groupIds: string[],
  userId: string,
  min: SpaceRole
) => {
  const roles = await getSpaceRoles(db, groupIds, userId);
  return groupIds.every((id) => roleAtLeast(roles.get(id) ?? null, min));
};

export const personalAccountWhere = (userId: string): Prisma.AccountWhereInput => ({
  userId,
  groupId: null,
});

export const visibleAccountWhere = (userId: string): Prisma.AccountWhereInput => ({
  OR: [personalAccountWhere(userId), { group: accessibleGroupWhere(userId) }],
});

/** Movements that belong to the user's own money: those on personal accounts. */
export const personalTransactionWhere = (userId: string): Prisma.TransactionWhereInput => ({
  account: personalAccountWhere(userId),
});

/**
 * Returns the account when the user may act on it with at least `min` role.
 * Personal accounts belong to their owner, who has every right on them.
 */
export const findAccessibleAccount = async (
  db: Db,
  accountId: string,
  userId: string,
  min: SpaceRole
) => {
  const account = await db.account.findUnique({ where: { id: accountId } });
  if (!account) return null;
  if (account.groupId === null) return account.userId === userId ? account : null;
  const role = await getSpaceRole(db, account.groupId, userId);
  return roleAtLeast(role, min) ? account : null;
};

/**
 * Group links for a movement: the requested tags plus the space that owns the
 * account, so shared-account movements always show up in their space.
 */
export const withAccountSpace = (groupIds: string[], accountGroupId: string | null) =>
  accountGroupId && !groupIds.includes(accountGroupId) ? [...groupIds, accountGroupId] : groupIds;

/**
 * Who may edit or delete a movement:
 * - personal account: its owner;
 * - shared account: an admin, or the editor who recorded it.
 */
export const canModifyTransaction = async (
  db: Db,
  tx: { userId: string; account: { userId: string; groupId: string | null } },
  userId: string
) => {
  if (tx.account.groupId === null) return tx.account.userId === userId;
  const role = await getSpaceRole(db, tx.account.groupId, userId);
  if (roleAtLeast(role, "admin")) return true;
  return roleAtLeast(role, "editor") && tx.userId === userId;
};
