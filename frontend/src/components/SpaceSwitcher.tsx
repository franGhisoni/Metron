import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { EASE_OUT } from "./ui/motion";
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
        className="btn-soft flex max-w-[11rem] items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm text-slate-100"
      >
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{
            backgroundColor: space?.color ?? "#94a3b8",
            boxShadow: `0 0 10px ${space?.color ?? "#94a3b8"}88`,
          }}
        />
        <span className="truncate">{space?.name ?? "Personal"}</span>
        {pending > 0 && (
          <span className="btn-primary rounded-full px-1.5 text-[10px] font-semibold">
            {pending}
          </span>
        )}
        <motion.span className="text-slate-500" aria-hidden animate={{ rotate: open ? 180 : 0 }}>
          ▾
        </motion.span>
      </button>

      <AnimatePresence>
      {open && (
        <motion.div
          role="listbox"
          className="card absolute left-0 z-50 mt-2 w-64 origin-top-left overflow-hidden"
          initial={{ opacity: 0, scale: 0.92, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.22, ease: EASE_OUT }}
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
            className="flex items-center justify-between border-t border-white/[0.05] px-3 py-2.5 text-xs text-slate-300 hover:bg-white/[0.04]"
          >
            <span>{spaces.length ? "Gestionar espacios" : "Crear un espacio compartido"}</span>
            {pending > 0 && <span className="text-brand-300">{pending} invitación(es)</span>}
          </Link>
        </motion.div>
      )}
      </AnimatePresence>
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
      "flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-white/[0.04]",
      active && "bg-white/[0.05]"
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
