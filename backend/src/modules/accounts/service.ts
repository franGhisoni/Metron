import type { Account, PrismaClient } from "@prisma/client";
import { serializeDecimal } from "../../lib/decimal.js";
import {
  findAccessibleAccount,
  roleAtLeast,
  type SpaceRole,
} from "../groups/access.js";

/**
 * `role` is the viewer's role on the account: "owner" for personal accounts,
 * the space role for shared ones.
 */
export const serializeAccount = (a: Account, role: SpaceRole = "owner") => ({
  id: a.id,
  name: a.name,
  type: a.type,
  currency: a.currency,
  balance: serializeDecimal(a.balance) ?? "0",
  closingDay: a.closingDay,
  dueDaysAfterClosing: a.dueDaysAfterClosing,
  dueDay: a.dueDay,
  dueMonthOffset: a.dueMonthOffset,
  creditLimit: serializeDecimal(a.creditLimit),
  groupId: a.groupId,
  canWrite: roleAtLeast(role, "editor"),
  canManage: roleAtLeast(role, "admin"),
  createdAt: a.createdAt.toISOString(),
  updatedAt: a.updatedAt.toISOString(),
});

/** Account the user can record movements on (personal, or shared as editor+). */
export const assertAccountWritable = (prisma: PrismaClient, accountId: string, userId: string) =>
  findAccessibleAccount(prisma, accountId, userId, "editor");
