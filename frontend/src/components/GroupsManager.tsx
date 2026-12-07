import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  useAcceptGroupInvite,
  useCreateGroup,
  useDeleteGroup,
  useDismissGroupInvite,
  useGroups,
  useInviteGroupMember,
  usePendingGroupInvites,
  useRemoveSpaceMember,
  useUpdateGroup,
  useUpdateSpaceMember,
} from "../hooks/queries";
import { useAuth } from "../lib/auth";
import PepperPanel from "./PepperPanel";
import { KIND_LABEL, ROLE_HINT, ROLE_LABEL, useSpaceStore } from "../lib/space";
import type {
  InvitableRole,
  SpaceKind,
  TransactionGroup,
  TransactionGroupMember,
} from "../lib/types";

type Draft = {
  name: string;
  color: string;
  kind: SpaceKind;
};

type DraftErrors = Partial<Record<keyof Draft, string>>;

const HEX = /^#[0-9a-fA-F]{6}$/;
const emptyDraft: Draft = { name: "", color: "#14b8a6", kind: "household" };
const emptyErrors: DraftErrors = {};
const INVITABLE: InvitableRole[] = ["viewer", "editor", "admin"];

const ERROR_COPY: Record<string, string> = {
  space_has_accounts: "El espacio tiene cuentas compartidas. Eliminalas o vacialas antes de borrarlo.",
  already_member: "Esa persona ya es miembro del espacio.",
  cannot_invite_self: "No podés invitarte a vos mismo.",
  group_already_exists: "Ya tenés un espacio con ese nombre.",
  forbidden: "Tu rol no permite hacer eso.",
  owner_cannot_leave: "El dueño no puede salir del espacio.",
};

/** Spaces (Hogar, Sodium, ...): members, roles and invitations. */
export default function GroupsManager() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const setActiveSpaceId = useSpaceStore((state) => state.setActiveSpaceId);
  const groupsQ = useGroups();
  const pendingInvitesQ = usePendingGroupInvites();
  const createGroup = useCreateGroup();
  const updateGroup = useUpdateGroup();
  const deleteGroup = useDeleteGroup();
  const inviteMember = useInviteGroupMember();
  const acceptInvite = useAcceptGroupInvite();
  const dismissInvite = useDismissGroupInvite();
  const updateMember = useUpdateSpaceMember();
  const removeMember = useRemoveSpaceMember();

  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [newDraft, setNewDraft] = useState<Draft>(emptyDraft);
  const [newErrors, setNewErrors] = useState<DraftErrors>(emptyErrors);
  const [editingGroup, setEditingGroup] = useState<TransactionGroup | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft);
  const [editErrors, setEditErrors] = useState<DraftErrors>(emptyErrors);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [inviteDrafts, setInviteDrafts] = useState<Record<string, { email: string; role: InvitableRole }>>({});

  const groups = groupsQ.data ?? [];
  const pendingInvites = pendingInvitesQ.data ?? [];
  const busy = createGroup.isPending || updateGroup.isPending;

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    try {
      setFeedback(null);
      await action();
      return true;
    } catch (error) {
      setFeedback(getErrorMessage(error, fallback));
      return false;
    }
  };

  const openAdd = () => {
    setFeedback(null);
    setAdding(true);
    setNewDraft(emptyDraft);
    setNewErrors(emptyErrors);
  };

  const closeAdd = () => {
    setAdding(false);
    setNewDraft(emptyDraft);
    setNewErrors(emptyErrors);
  };

  const startEdit = (group: TransactionGroup) => {
    setFeedback(null);
    setEditingGroup(group);
    setEditDraft({ name: group.name, color: group.color, kind: group.kind });
    setEditErrors(emptyErrors);
  };

  const cancelEdit = () => {
    setEditingGroup(null);
    setEditDraft(emptyDraft);
    setEditErrors(emptyErrors);
  };

  const saveNew = async () => {
    const errors = validateDraft(newDraft);
    if (hasErrors(errors)) {
      setNewErrors(errors);
      return;
    }
    if (await run(() => createGroup.mutateAsync(toPayload(newDraft)), "No pudimos crear el espacio.")) {
      closeAdd();
    }
  };

  const saveEdit = async () => {
    if (!editingGroup) return;
    const errors = validateDraft(editDraft);
    if (hasErrors(errors)) {
      setEditErrors(errors);
      return;
    }
    const ok = await run(
      () => updateGroup.mutateAsync({ id: editingGroup.id, ...toPayload(editDraft) }),
      "No pudimos guardar el espacio."
    );
    if (ok) cancelEdit();
  };

  const remove = async (group: TransactionGroup) => {
    const confirmed = confirm(
      `Eliminar "${group.name}"? Los movimientos personales quedan igual, solo pierden esta etiqueta. Los miembros dejan de verlo.`
    );
    if (!confirmed) return;
    setDeletingId(group.id);
    await run(() => deleteGroup.mutateAsync(group.id), "No pudimos eliminar el espacio.");
    if (editingGroup?.id === group.id) cancelEdit();
    setDeletingId(null);
  };

  const inviteDraftFor = (groupId: string) =>
    inviteDrafts[groupId] ?? { email: "", role: "editor" as InvitableRole };

  const sendInvite = async (group: TransactionGroup) => {
    const draft = inviteDraftFor(group.id);
    const email = draft.email.trim().toLowerCase();
    if (!email) return;
    const ok = await run(
      () => inviteMember.mutateAsync({ groupId: group.id, email, role: draft.role }),
      "No pudimos crear la invitación."
    );
    if (ok) setInviteDrafts((prev) => ({ ...prev, [group.id]: { email: "", role: draft.role } }));
  };

  const leaveOrRemove = async (group: TransactionGroup, member: TransactionGroupMember) => {
    const leaving = member.userId === user?.id;
    const ok = confirm(
      leaving
        ? `Salir de "${group.name}"? Vas a dejar de ver su panel y sus cuentas compartidas.`
        : `Quitar a ${member.email} de "${group.name}"? Sus movimientos ya cargados se conservan.`
    );
    if (!ok) return;
    await run(
      () => removeMember.mutateAsync({ groupId: group.id, userId: member.userId }),
      "No pudimos actualizar los miembros."
    );
  };

  const openPanel = (group: TransactionGroup) => {
    setActiveSpaceId(group.id);
    navigate("/");
  };

  return (
    <>
      <div id="espacios" className="scroll-mt-24 rounded-xl border border-slate-800 bg-slate-900 p-4 text-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="text-xs uppercase tracking-wide text-slate-400">Espacios</div>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                {groups.length}
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Un espacio junta las finanzas de un hogar o un negocio. Invitá a otras personas y
              elegí qué puede hacer cada una: ver el panel, cargar gastos e ingresos o administrar.
            </p>
          </div>
          <button
            onClick={adding ? closeAdd : openAdd}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-brand-500 hover:text-brand-300"
          >
            {adding ? "Cerrar formulario" : "+ Nuevo espacio"}
          </button>
        </div>

        {pendingInvites.length > 0 && (
          <div className="mb-4 space-y-2 rounded-xl border border-brand-900/60 bg-brand-950/20 p-3">
            <div className="text-xs uppercase tracking-wide text-brand-300">Te invitaron</div>
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="grid gap-3 rounded-lg bg-slate-950/50 p-3 sm:grid-cols-[minmax(0,1fr)_auto]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-3 w-3 rounded-full border border-white/10"
                      style={{ backgroundColor: invite.groupColor }}
                    />
                    <span className="truncate text-sm font-medium text-slate-100">{invite.groupName}</span>
                    <RoleBadge role={invite.role} />
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {invite.invitedByEmail} te invitó. {ROLE_HINT[invite.role]}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void run(() => acceptInvite.mutateAsync(invite.id), "No pudimos aceptar la invitación.")}
                    disabled={acceptInvite.isPending || dismissInvite.isPending}
                    className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50"
                  >
                    Aceptar
                  </button>
                  <button
                    onClick={() => void run(() => dismissInvite.mutateAsync(invite.id), "No pudimos rechazar la invitación.")}
                    disabled={acceptInvite.isPending || dismissInvite.isPending}
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-slate-600 disabled:opacity-50"
                  >
                    Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {feedback && (
          <div className="mb-4 rounded-md border border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {feedback}
          </div>
        )}

        {adding && (
          <div className="mb-4 rounded-xl border border-slate-700 bg-slate-950/70 p-4">
            <div className="mb-3 text-sm font-medium text-slate-100">Nuevo espacio</div>
            <p className="mb-3 text-xs text-slate-400">
              Por ejemplo "Hogar" con tu pareja, o "Sodium" con tus socios.
            </p>
            <DraftForm
              draft={newDraft}
              errors={newErrors}
              setField={(field, value) => updateDraftField(setNewDraft, setNewErrors, field, value)}
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={closeAdd} className="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-300">
                Cancelar
              </button>
              <button
                onClick={() => void saveNew()}
                disabled={createGroup.isPending}
                className="rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
              >
                {createGroup.isPending ? "Creando..." : "Crear espacio"}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          {groupsQ.isLoading && groups.length === 0 ? (
            <div className="rounded-xl border border-slate-800 px-4 py-6 text-sm text-slate-500">Cargando espacios...</div>
          ) : groups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-sm text-slate-500">
              Todavía no tenés espacios compartidos. Creá uno para tu hogar o tu negocio e invitá a quien quieras.
            </div>
          ) : (
            groups.map((group) => {
              const invite = inviteDraftFor(group.id);
              const isOwner = group.role === "owner";
              return (
                <div key={group.id} className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="inline-block h-9 w-9 shrink-0 rounded-xl border border-white/10"
                        style={{ backgroundColor: group.color }}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-base font-medium text-slate-100">{group.name}</span>
                          <RoleBadge role={group.role} />
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {KIND_LABEL[group.kind] ?? "Espacio"} · {group.members.length} miembro(s) ·{" "}
                          {group.accountCount} cuenta(s) compartida(s)
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => openPanel(group)}
                        className="rounded-md bg-slate-800 px-3 py-1.5 text-xs text-slate-100 hover:bg-slate-700"
                      >
                        Ver panel
                      </button>
                      {group.canManage && (
                        <button
                          onClick={() => startEdit(group)}
                          disabled={busy}
                          className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-brand-500 hover:text-brand-300 disabled:opacity-50"
                        >
                          Editar
                        </button>
                      )}
                      {isOwner && (
                        <button
                          onClick={() => void remove(group)}
                          disabled={busy || deletingId === group.id}
                          className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:border-rose-500 hover:text-rose-300 disabled:opacity-50"
                        >
                          {deletingId === group.id ? "Eliminando..." : "Eliminar"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 divide-y divide-slate-800/80 overflow-hidden rounded-lg border border-slate-800">
                    {group.members.map((member) => (
                      <MemberRow
                        key={member.userId}
                        group={group}
                        member={member}
                        isSelf={member.userId === user?.id}
                        disabled={updateMember.isPending || removeMember.isPending}
                        onRole={(role) =>
                          void run(
                            () => updateMember.mutateAsync({ groupId: group.id, userId: member.userId, role }),
                            "No pudimos cambiar el rol."
                          )
                        }
                        onRemove={() => void leaveOrRemove(group, member)}
                      />
                    ))}
                    {group.pendingInvites.map((pending) => (
                      <div key={pending.id} className="flex items-center justify-between gap-3 bg-slate-950/40 px-3 py-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm text-slate-400">{pending.email}</div>
                          <div className="text-[11px] text-slate-500">Invitación pendiente · {ROLE_LABEL[pending.role]}</div>
                        </div>
                        <button
                          onClick={() => void run(() => dismissInvite.mutateAsync(pending.id), "No pudimos revocar la invitación.")}
                          className="text-xs text-slate-500 hover:text-rose-300"
                        >
                          Revocar
                        </button>
                      </div>
                    ))}
                  </div>

                  {group.canManage && (
                    <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
                      <input
                        value={invite.email}
                        onChange={(event) =>
                          setInviteDrafts((prev) => ({ ...prev, [group.id]: { ...invite, email: event.target.value } }))
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter") void sendInvite(group);
                        }}
                        className={inputCls}
                        placeholder="email de la persona"
                        type="email"
                      />
                      <select
                        value={invite.role}
                        onChange={(event) =>
                          setInviteDrafts((prev) => ({
                            ...prev,
                            [group.id]: { ...invite, role: event.target.value as InvitableRole },
                          }))
                        }
                        className={inputCls}
                        title={ROLE_HINT[invite.role]}
                      >
                        {INVITABLE.filter((role) => isOwner || role !== "admin").map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABEL[role]}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => void sendInvite(group)}
                        disabled={inviteMember.isPending || !invite.email.trim()}
                        className="rounded-md bg-brand-600 px-3 py-2 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50"
                      >
                        Invitar
                      </button>
                      <p className="text-[11px] text-slate-500 sm:col-span-3">
                        {ROLE_HINT[invite.role]} Si todavía no tiene cuenta, ve la invitación al registrarse con ese email.
                      </p>
                    </div>
                  )}

                  {group.canManage && group.kind === "business" && <PepperPanel group={group} />}
                </div>
              );
            })
          )}
        </div>
      </div>

      {editingGroup && (
        <ModalShell title={`Editar ${editingGroup.name}`} onClose={cancelEdit}>
          <DraftForm
            draft={editDraft}
            errors={editErrors}
            setField={(field, value) => updateDraftField(setEditDraft, setEditErrors, field, value)}
          />
          <div className="mt-4 flex justify-end gap-2">
            <button onClick={cancelEdit} className="rounded-md border border-slate-700 px-3 py-2 text-sm text-slate-300">
              Cancelar
            </button>
            <button
              onClick={() => void saveEdit()}
              disabled={updateGroup.isPending}
              className="rounded-md bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-500 disabled:opacity-50"
            >
              {updateGroup.isPending ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </ModalShell>
      )}
    </>
  );
}

function MemberRow({
  group,
  member,
  isSelf,
  disabled,
  onRole,
  onRemove,
}: {
  group: TransactionGroup;
  member: TransactionGroupMember;
  isSelf: boolean;
  disabled: boolean;
  onRole: (role: InvitableRole) => void;
  onRemove: () => void;
}) {
  const actorIsOwner = group.role === "owner";
  // Mirrors the API: the owner manages everyone; admins manage editors and viewers.
  const canChangeRole =
    !isSelf && member.role !== "owner" && (actorIsOwner || (group.canManage && member.role !== "admin"));
  const canRemove =
    member.role !== "owner" &&
    (isSelf || actorIsOwner || (group.canManage && member.role !== "admin"));

  return (
    <div className="flex items-center justify-between gap-3 bg-slate-950/40 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[11px] font-medium uppercase text-slate-300">
          {member.email.slice(0, 2)}
        </span>
        <div className="min-w-0">
          <div className="truncate text-sm text-slate-200">
            {member.email}
            {isSelf && <span className="text-slate-500"> (vos)</span>}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {canChangeRole ? (
          <select
            value={member.role}
            disabled={disabled}
            onChange={(event) => onRole(event.target.value as InvitableRole)}
            className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
            aria-label={`Rol de ${member.email}`}
          >
            {INVITABLE.filter((role) => actorIsOwner || role !== "admin").map((role) => (
              <option key={role} value={role}>
                {ROLE_LABEL[role]}
              </option>
            ))}
          </select>
        ) : (
          <RoleBadge role={member.role} />
        )}
        {canRemove && (
          <button onClick={onRemove} disabled={disabled} className="text-xs text-slate-500 hover:text-rose-300 disabled:opacity-50">
            {isSelf ? "Salir" : "Quitar"}
          </button>
        )}
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: keyof typeof ROLE_LABEL }) {
  const tone =
    role === "owner" || role === "admin"
      ? "border-brand-800 text-brand-300"
      : role === "editor"
        ? "border-slate-600 text-slate-200"
        : "border-slate-700 text-slate-400";
  return (
    <span title={ROLE_HINT[role]} className={`rounded-full border px-2 py-0.5 text-[10px] ${tone}`}>
      {ROLE_LABEL[role]}
    </span>
  );
}

function DraftForm({
  draft,
  errors,
  setField,
}: {
  draft: Draft;
  errors: DraftErrors;
  setField: <K extends keyof Draft>(field: K, value: Draft[K]) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <Field label="Nombre" error={errors.name}>
        <input
          value={draft.name}
          onChange={(event) => setField("name", event.target.value)}
          className={inputCls}
          placeholder="Hogar"
        />
      </Field>

      <Field label="Tipo">
        <select
          value={draft.kind}
          onChange={(event) => setField("kind", event.target.value as SpaceKind)}
          className={inputCls}
        >
          {(Object.keys(KIND_LABEL) as SpaceKind[]).map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABEL[kind]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Color" error={errors.color}>
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={draft.color}
            onChange={(event) => setField("color", event.target.value)}
            className="h-10 w-12 cursor-pointer rounded border border-slate-700 bg-slate-950"
          />
          <input
            value={draft.color}
            onChange={(event) => setField("color", event.target.value)}
            className={inputCls}
            placeholder="#14b8a6"
          />
        </div>
      </Field>
    </div>
  );
}

function ModalShell({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="text-base font-semibold text-slate-100">{title}</div>
          <button onClick={onClose} className="rounded-md border border-slate-700 px-3 py-1 text-xs text-slate-300">
            Cerrar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs uppercase tracking-wide text-slate-400">{label}</span>
      {children}
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </label>
  );
}

function updateDraftField<K extends keyof Draft>(
  setDraft: React.Dispatch<React.SetStateAction<Draft>>,
  setErrors: React.Dispatch<React.SetStateAction<DraftErrors>>,
  field: K,
  value: Draft[K]
) {
  setDraft((prev) => ({ ...prev, [field]: value }));
  setErrors((prev) => ({ ...prev, [field]: undefined }));
}

function validateDraft(draft: Draft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.name.trim()) errors.name = "Ingresá un nombre.";
  else if (draft.name.trim().length > 40) errors.name = "Usá hasta 40 caracteres.";
  if (!HEX.test(draft.color)) errors.color = "Usá formato #RRGGBB.";
  return errors;
}

function hasErrors(errors: DraftErrors) {
  return Object.values(errors).some(Boolean);
}

function toPayload(draft: Draft): Draft {
  return { name: draft.name.trim(), color: draft.color, kind: draft.kind };
}

function getErrorMessage(error: unknown, fallback: string) {
  const response = (error as { response?: { data?: { error?: string; message?: string } } })?.response;
  const code = response?.data?.error;
  if (code && ERROR_COPY[code]) return ERROR_COPY[code];
  const message = response?.data?.message ?? code;
  if (typeof message === "string" && message.trim()) return message.replaceAll("_", " ");
  return fallback;
}

const inputCls =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-brand-500";
