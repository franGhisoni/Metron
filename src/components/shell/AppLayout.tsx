import { AnimatePresence, motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { BRAND } from '@/config'
import { cn } from '@/lib/utils'

export interface NavItem<T extends string> {
  id: T
  label: string
  icon: LucideIcon
  badge?: number
}

/** Layout de portal y panel: menú lateral con indicador que se desliza, tabs arriba en celular y transición entre secciones. */
export function AppLayout<T extends string>({
  items,
  active,
  onChange,
  children,
  header,
  footer,
  layoutKey,
  subtitle,
}: {
  items: NavItem<T>[]
  active: T
  onChange: (id: T) => void
  children: ReactNode
  header?: ReactNode
  footer?: ReactNode
  layoutKey: string
  subtitle: string
}) {
  return (
    <div className="relative min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="on-dark sticky top-0 hidden h-screen flex-col overflow-hidden bg-[#0a1628] p-4 lg:flex">
        <div className="sidebar-glow" />
        <div className="relative mb-8 flex items-center gap-2.5 px-2 pt-2">
          <div className="grid size-9 place-items-center rounded-xl bg-[image:var(--accent-grad)] on-dark text-white font-display text-sm font-bold">{BRAND.short}</div>
          <div className="leading-tight">
            <div className="font-display text-[15px] font-semibold">{BRAND.name}</div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">{subtitle}</div>
          </div>
        </div>
        <nav className="relative flex flex-col gap-1">
          {items.map((it, i) => (
            <motion.button
              key={it.id}
              onClick={() => onChange(it.id)}
              initial={{ opacity: 0, x: -14 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 + i * 0.05, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className={cn('group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors', active === it.id ? 'text-white' : 'text-mist hover:text-white')}
            >
              {active === it.id && (
                <motion.span layoutId={`${layoutKey}-nav`} className="absolute inset-0 rounded-xl border border-white/10 bg-gradient-to-r from-white/12 to-white/4 shadow-[inset_0_1px_0_rgba(255,255,255,.08)]" transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
                  <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[#6fd3a8] shadow-[0_0_12px_2px_rgba(111,211,168,.6)]" />
                </motion.span>
              )}
              <it.icon className="relative size-4 transition-transform duration-500 group-hover:scale-110" strokeWidth={1.8} />
              <span className="relative transition-transform duration-500 ease-[cubic-bezier(.16,1,.3,1)] group-hover:translate-x-0.5">{it.label}</span>
              {!!it.badge && <span className="relative ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-[#6fd3a8]/15 px-1.5 text-[10px] text-[#6fd3a8] ring-1 ring-[#6fd3a8]/30">{it.badge}</span>}
            </motion.button>
          ))}
        </nav>
        <div className="relative mt-auto">{footer}</div>
      </aside>

      <div className="relative min-w-0">
        <motion.div
          key={`bar-${active}`}
          className="pointer-events-none fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-[image:var(--accent-grad)] lg:left-[248px]"
          initial={{ scaleX: 0, opacity: 1 }}
          animate={{ scaleX: [0, 0.7, 1], opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, times: [0, 0.6, 1], ease: [0.16, 1, 0.3, 1] }}
        />
        {/* tabs en celular y tablet */}
        <div className="sticky z-30 border-b border-white/8 bg-[#ffffff] lg:hidden" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
          <div className="flex items-center gap-2 px-4 pt-3">
            <div className="grid size-7 place-items-center rounded-lg bg-[image:var(--accent-grad)] on-dark text-white font-display text-[11px] font-bold">{BRAND.short}</div>
            <div className="font-display text-sm font-semibold">{BRAND.name}</div>
            <div className="ml-auto text-[10px] font-semibold uppercase tracking-[0.16em] text-mist">{subtitle}</div>
          </div>
          <div className="scroll-thin flex gap-1 overflow-x-auto px-3 py-2">
            {items.map((it) => (
              <button key={it.id} onClick={() => onChange(it.id)} className={cn('relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold', active === it.id ? 'text-white' : 'text-mist')}>
                {active === it.id && <motion.span layoutId={`${layoutKey}-tab`} className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                <it.icon className="relative size-3.5" />
                <span className="relative">{it.label}</span>
                {!!it.badge && <span className="relative rounded-full bg-brand/30 px-1.5 text-[10px] text-brand-soft">{it.badge}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-auto w-full max-w-7xl px-[max(16px,env(safe-area-inset-left,0px))] pb-28 pt-6 sm:px-6 lg:px-10 lg:pt-8">
          {header}
          <AnimatePresence mode="wait">
            <motion.div
              key={active}
              initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } }}
              exit={{ opacity: 0, y: -12, filter: 'blur(6px)', transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
