import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useGroups } from "../hooks/queries";
import type { SpaceKind, SpaceRole, TransactionGroup } from "./types";

type SpaceState = {
  /** null = the personal space (the user's own accounts). */
  activeSpaceId: string | null;
  setActiveSpaceId: (id: string | null) => void;
};

export const useSpaceStore = create<SpaceState>()(
  persist(
    (set) => ({
      activeSpaceId: null,
      setActiveSpaceId: (id) => set({ activeSpaceId: id }),
    }),
    { name: "metron:active-space" }
  )
);

export type ActiveSpace = {
  /** The shared space, or null in the personal scope. */
  space: TransactionGroup | null;
  spaceId: string | null;
  isShared: boolean;
  role: SpaceRole;
  canWrite: boolean;
  canManage: boolean;
  /** Query params for scoped endpoints. */
  scopedParams: { groupIds: string[] } | undefined;
  setActiveSpaceId: (id: string | null) => void;
  spaces: TransactionGroup[];
  isLoading: boolean;
};

/**
 * Resolves the active space against the spaces the user can still open: a stale
 * id (left the space, another user on this device) falls back to personal.
 */
export const useActiveSpace = (): ActiveSpace => {
  const { activeSpaceId, setActiveSpaceId } = useSpaceStore();
  const groupsQ = useGroups();
  const spaces = groupsQ.data ?? [];
  const space = activeSpaceId ? spaces.find((g) => g.id === activeSpaceId) ?? null : null;
  const role: SpaceRole = space ? space.role : "owner";
  return {
    space,
    spaceId: space?.id ?? null,
    isShared: !!space,
    role,
    canWrite: space ? space.canWrite : true,
    canManage: space ? space.canManage : true,
    scopedParams: space ? { groupIds: [space.id] } : undefined,
    setActiveSpaceId,
    spaces,
    isLoading: groupsQ.isLoading,
  };
};

export const ROLE_LABEL: Record<SpaceRole, string> = {
  owner: "Dueño",
  admin: "Admin",
  editor: "Carga",
  viewer: "Solo ve",
};

export const ROLE_HINT: Record<SpaceRole, string> = {
  owner: "Creó el espacio. Puede todo, incluso eliminarlo.",
  admin: "Invita gente, administra cuentas y corrige cualquier movimiento.",
  editor: "Carga gastos e ingresos y edita los propios.",
  viewer: "Ve el panel, los reportes y los movimientos.",
};

export const KIND_LABEL: Record<SpaceKind, string> = {
  household: "Hogar",
  business: "Negocio",
  other: "Otro",
};
