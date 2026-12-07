import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { usePendingGroupInvites } from "../hooks/queries";
import { KIND_LABEL, ROLE_LABEL, useActiveSpace } from "../lib/space";

/** Header control that sets the space every page reads (Personal, Hogar, Sodium...). */
export const SpaceSwitcher = () => {
  const { space, spaces, setActiveSpaceId } = useActiveSpace();
  const invitesQ = usePendingGroupInvites();
  const pending = invitesQ.data?.length ?? 0;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setOpen(false);
        return;
      }
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = (id: string | null) => {
    setActiveSpaceId(id);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex max-w-[11rem] items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 transition hover:border-slate-500"
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: space?.color ?? "#94a3b8" }}
        />
        <span className="truncate">{space?.name ?? "Personal"}</span>
        {pending > 0 && (
          <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-white">
            {pending}
          </span>
        )}
        <span className="text-slate-500" aria-hidden>
          ▾
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-xl shadow-black/40"
        >
          <SpaceOption
            active={!space}
            color="#94a3b8"
            name="Personal"
            meta="Tus cuentas y movimientos"
            onClick={() => choose(null)}
          />
          {spaces.map((item) => (
            <SpaceOption
              key={item.id}
              active={space?.id === item.id}
              color={item.color}
              name={item.name}
              meta={`${KIND_LABEL[item.kind] ?? "Espacio"} · ${ROLE_LABEL[item.role]} · ${item.members.length} miembro(s)`}
              onClick={() => choose(item.id)}
            />
          ))}
          <Link
            to="/settings#espacios"
            onClick={() => setOpen(false)}
            className="flex items-center justify-between border-t border-slate-800 px-3 py-2.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            <span>{spaces.length ? "Gestionar espacios" : "Crear un espacio compartido"}</span>
            {pending > 0 && <span className="text-brand-300">{pending} invitación(es)</span>}
          </Link>
        </div>
      )}
    </div>
  );
};

const SpaceOption = ({
  active,
  color,
  name,
  meta,
  onClick,
}: {
  active: boolean;
  color: string;
  name: string;
  meta: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    role="option"
    aria-selected={active}
    onClick={onClick}
    className={clsx(
      "flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-800",
      active && "bg-slate-800/70"
    )}
  >
    <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
    <span className="min-w-0 flex-1">
      <span className="block truncate text-sm text-slate-100">{name}</span>
      <span className="block truncate text-[11px] text-slate-500">{meta}</span>
    </span>
    {active && <span className="text-brand-400">✓</span>}
  </button>
);
