import { Link, NavLink, useLocation, useOutlet } from "react-router-dom";
import clsx from "clsx";
import { motion } from "motion/react";
import { useAuth } from "../lib/auth";
import { useCurrencyStore } from "../lib/currency";
import { useActiveSpace } from "../lib/space";
import { SpaceSwitcher } from "./SpaceSwitcher";
import { EASE_OUT, PageTransition } from "./ui/motion";
import { Logo } from "./ui/Logo";

const NAV = [
  { to: "/", label: "Panel" },
  { to: "/reports", label: "Reportes" },
  { to: "/transactions", label: "Movimientos" },
  { to: "/plan", label: "Plan" },
  { to: "/accounts", label: "Cuentas" },
  { to: "/goals", label: "Metas" },
  { to: "/investments", label: "Inversiones" },
  { to: "/settings", label: "Ajustes" },
];

const PILL_SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;

export const Layout = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const outlet = useOutlet();
  const { canWrite } = useActiveSpace();
  const showQuickAdd = location.pathname !== "/transactions" && canWrite;

  return (
    <div className="flex min-h-full flex-col">
      <div className="app-backdrop" aria-hidden />

      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-4">
        <div className="mx-auto max-w-6xl rounded-2xl border border-white/[0.04] bg-slate-900/75 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.7)] backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-3">
              <Link to="/" className="flex items-center gap-2" aria-label="Metron, ir al panel">
                <Logo />
                <span className="hidden font-display text-[15px] font-semibold tracking-tight text-gradient md:inline">
                  Metron
                </span>
              </Link>
              <SpaceSwitcher />
            </div>

            <nav className="hidden items-center gap-0.5 lg:flex">
              {NAV.map((item) => (
                <NavItem key={item.to} to={item.to} label={item.label} layoutId="nav-pill" />
              ))}
            </nav>

            <div className="flex items-center gap-2 text-sm">
              <CurrencySwitch />
              <span className="hidden max-w-[11rem] truncate text-xs text-slate-500 xl:inline">{user?.email}</span>
              <button
                onClick={() => void logout()}
                className="btn-soft rounded-xl px-3 py-1.5 text-xs"
                title={user?.email ?? undefined}
              >
                Salir
              </button>
            </div>
          </div>

          <nav className="no-scrollbar flex gap-0.5 overflow-x-auto border-t border-white/[0.04] px-2 py-1.5 lg:hidden">
            {NAV.map((item) => (
              <NavItem key={item.to} to={item.to} label={item.label} layoutId="nav-pill-mobile" compact />
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:pb-10">
        <PageTransition routeKey={location.pathname}>{outlet}</PageTransition>
      </main>

      {showQuickAdd && (
        <motion.div
          className="fixed bottom-5 right-5 z-40 sm:hidden"
          initial={{ scale: 0, rotate: -90 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.2 }}
        >
          <Link
            to="/transactions"
            aria-label="Agregar movimiento"
            className="btn-primary flex h-14 w-14 items-center justify-center rounded-2xl text-3xl leading-none"
          >
            +
          </Link>
        </motion.div>
      )}
    </div>
  );
};

const NavItem = ({
  to,
  label,
  layoutId,
  compact,
}: {
  to: string;
  label: string;
  layoutId: string;
  compact?: boolean;
}) => (
  <NavLink
    to={to}
    end={to === "/"}
    className={({ isActive }) =>
      clsx(
        "relative shrink-0 rounded-xl transition-colors",
        compact ? "px-3 py-1.5 text-xs" : "px-2.5 py-1.5 text-[13px] xl:px-3 xl:text-sm",
        isActive ? "text-white" : "text-slate-400 hover:text-slate-200"
      )
    }
  >
    {({ isActive }) => (
      <>
        {isActive && (
          <motion.span layoutId={layoutId} className="pill-active absolute inset-0 rounded-xl" transition={PILL_SPRING} />
        )}
        <span className="relative">{label}</span>
      </>
    )}
  </NavLink>
);

const CurrencySwitch = () => {
  const { displayCurrency, setDisplayCurrency } = useCurrencyStore();
  return (
    <div className="segmented" role="group" aria-label="Moneda de visualización">
      {(["ARS", "USD"] as const).map((currency) => {
        const active = displayCurrency === currency;
        return (
          <button
            key={currency}
            type="button"
            onClick={() => setDisplayCurrency(currency)}
            aria-pressed={active}
            className={clsx(
              "relative rounded-lg px-2.5 py-1 text-xs font-medium",
              active ? "text-slate-950" : "text-slate-400 hover:text-slate-200"
            )}
          >
            {active && (
              <motion.span
                layoutId="currency-pill"
                className="absolute inset-0 rounded-lg bg-gradient-to-br from-brand-300 to-brand-500 shadow-[0_4px_12px_-4px_rgba(61,211,176,0.6)]"
                transition={PILL_SPRING}
              />
            )}
            <span className="relative">{currency}</span>
          </button>
        );
      })}
    </div>
  );
};
