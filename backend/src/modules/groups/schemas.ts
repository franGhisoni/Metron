import { z } from "zod";
import { INVITABLE_ROLES } from "./access.js";

const HEX = /^#[0-9a-fA-F]{6}$/;

export const SPACE_KINDS = ["household", "business", "other"] as const;

export const CreateGroupBody = z.object({
  name: z.string().trim().min(1).max(60),
  color: z.string().regex(HEX, "invalid_hex_color"),
  kind: z.enum(SPACE_KINDS).optional(),
});
export type CreateGroupBody = z.infer<typeof CreateGroupBody>;

export const UpdateGroupBody = CreateGroupBody.partial();
export type UpdateGroupBody = z.infer<typeof UpdateGroupBody>;

export const GroupIdParam = z.object({ id: z.string().min(1) });
export const InviteIdParam = z.object({ inviteId: z.string().min(1) });
export const MemberParam = z.object({ id: z.string().min(1), userId: z.string().min(1) });

export const InviteGroupBody = z.object({
  email: z.string().trim().email().max(255).transform((email) => email.toLowerCase()),
  role: z.enum(INVITABLE_ROLES).default("editor"),
});
export type InviteGroupBody = z.infer<typeof InviteGroupBody>;

export const UpdateMemberBody = z.object({
  role: z.enum(INVITABLE_ROLES),
});
