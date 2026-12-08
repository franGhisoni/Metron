import type { ReactNode } from "react";
import { Logo } from "./Logo";

/** Frame for login and signup: brand on top, the form card below. */
export const AuthShell = ({ children, subtitle }: { children: ReactNode; subtitle: string }) => (
  <div className="flex min-h-full items-center justify-center p-4">
    <div className="app-backdrop" aria-hidden />
    <div className="page-enter w-full max-w-sm">
      <div className="mb-6 flex flex-col items-center text-center">
        <Logo size="lg" />
        <div className="mt-3 font-display text-2xl font-semibold tracking-tight text-gradient">Metron</div>
        <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
      </div>
      {children}
    </div>
  </div>
);
