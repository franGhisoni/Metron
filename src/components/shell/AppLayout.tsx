import { AnimatePresence, motion } from 'motion/react'
import { Bell, PanelLeft, Plus, Search, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BRAND } from '@/config'
import { useNotYet } from '@/components/ui'
import { cn } from '@/lib/utils'
import { registerFrame } from './LiquidGlass'

export interface NavItem<T extends string> {
  id: T
  label: string
  icon: LucideIcon
  badge?: number
  /** separa este ítem del grupo anterior con una línea */
  divider?: boolean
}

export interface TopAction {
  label: string
  onClick: () => void
}

/**
 * Layout de portal y panel. En escritorio: una ventana de vidrio ahumado (el marco) con menú lateral,
 * barra superior con búsqueda y acciones, y el contenido con scroll propio. En celular: barra con tabs arriba.
 */
export function AppLayout<T extends string>({
  items,
  active,
  onChange,
  children,
  header,
  footer,
  highlight,
  layoutKey,
  subtitle,
  search = 'Buscar',
  primary,
  bell,
  user,
}: {
  items: NavItem<T>[]
  active: T
  onChange: (id: T) => void
  children: ReactNode
  header?: ReactNode
  /** fila de usuario al pie del menú */
  footer?: ReactNode
  /** tarjeta destacada arriba del pie (dato clave del día) */
  highlight?: ReactNode
  layoutKey: string
  subtitle: string
  search?: string
  primary?: TopAction
  bell?: { onClick: () => void; dot?: boolean; label: string }
  user?: { name: string; onClick?: () => void }
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  const notYet = useNotYet()

  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    return registerFrame(el, 28)
  }, [])
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }, [active])

  const ini = user?.name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')

  return (
    <div ref={frameRef} className="relative min-h-screen lg:fixed lg:inset-3 lg:min-h-0 lg:overflow-hidden lg:rounded-[28px] xl:inset-4">
      <div className="app-frame pointer-events-none absolute inset-0 z-0 hidden rounded-[inherit] lg:block" />
      <div className={cn('relative z-10 lg:grid lg:h-full lg:transition-[grid-template-columns] lg:duration-300', collapsed ? 'lg:grid-cols-[84px_1fr]' : 'lg:grid-cols-[256px_1fr]')}>
        {/* ---------- menú lateral (escritorio) ---------- */}
        <aside className="hidden h-full min-h-0 flex-col border-r border-white/[0.06] px-3.5 pb-3.5 pt-5 lg:flex">
          <div className={cn('mb-7 flex items-center gap-2.5 pl-1.5', collapsed && 'flex-col pl-0')}>
            <div className="on-mint grid size-10 shrink-0 place-items-center rounded-xl bg-[image:var(--accent-grad)] on-mint font-display text-[13px] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,.6)]">{BRAND.short}</div>
            {!collapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate font-display text-[17px] font-semibold tracking-tight">{BRAND.name}</div>
                <div className="truncate text-[11px] text-mist">{subtitle}</div>
              </div>
            )}
            <button
              onClick={() => setCollapsed((c) => !c)}
              className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-mist transition-colors hover:text-white"
              title={collapsed ? 'Expandir menú' : 'Contraer menú'}
              aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
            >
              <PanelLeft className="size-4" strokeWidth={1.7} />
            </button>
          </div>
          <nav className="flex flex-col gap-1">
            {items.map((it) => (
              <div key={it.id}>
                {it.divider && <div className="mx-2 my-3 h-px bg-white/[0.07]" />}
                <button
                  onClick={() => onChange(it.id)}
                  title={collapsed ? it.label : undefined}
                  aria-label={it.badge ? `${it.label} (${it.badge})` : it.label}
                  className={cn(
                    'relative flex w-full items-center gap-3 rounded-[14px] px-3.5 py-3 text-left text-[14px] font-medium transition-colors',
                    collapsed && 'justify-center px-0',
                    active === it.id ? 'on-mint' : 'text-fog hover:bg-white/[0.04] hover:text-white',
                  )}
                >
                  {active === it.id && (
                    <motion.span
                      layoutId={`${layoutKey}-nav`}
                      className="absolute inset-0 rounded-[14px] bg-[image:var(--accent-grad)] on-mint shadow-[inset_0_1px_0_rgba(255,255,255,.55),0_10px_30px_-12px_rgba(176,231,195,.55)]"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <it.icon className="relative size-[18px] shrink-0" strokeWidth={1.7} />
                  {!collapsed && <span className="relative">{it.label}</span>}
                  {!!it.badge &&
                    (collapsed ? (
                      <span className={cn('absolute right-3 top-2.5 size-2 rounded-full ring-2', active === it.id ? 'bg-[#0b1a12] ring-transparent' : 'bg-mint ring-ink-900')} />
                    ) : (
                      <span className={cn('relative ml-auto grid h-5 min-w-5 place-items-center rounded-md px-1.5 text-[10px] font-semibold', active === it.id ? 'bg-[#0b1a12]/12 text-[#0b1a12]' : 'bg-white/[0.08] text-fog')}>{it.badge}</span>
                    ))}
                </button>
              </div>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-3">
            {!collapsed && highlight}
            {footer && (
              <div className={cn('border-t border-white/[0.07] pt-3', collapsed && '[&_.hide-collapsed]:hidden')}>
                {footer}
              </div>
            )}
          </div>
        </aside>

        {/* ---------- columna principal ---------- */}
        <div className="flex min-h-0 min-w-0 flex-col">
          {/* barra superior (escritorio) */}
          <div className="hidden shrink-0 items-center gap-3 px-8 pb-2 pt-5 lg:flex xl:px-10">
            <button
              onClick={() => notYet('La búsqueda')}
              className="ml-auto flex h-11 w-full max-w-[380px] items-center gap-2.5 rounded-full border border-white/[0.08] bg-white/[0.035] pl-4 pr-1.5 text-left text-[13px] text-mist transition-colors hover:border-white/15 hover:text-fog"
            >
              <Search className="size-4 shrink-0" strokeWidth={1.8} />
              <span className="flex-1 truncate">{search}</span>
              <span className="kbd">Ctrl K</span>
            </button>
            {primary && (
              <button onClick={primary.onClick} title={primary.label} aria-label={primary.label} className="btn-primary grid size-11 shrink-0 place-items-center rounded-full active:scale-95">
                <Plus className="size-5" strokeWidth={2} />
              </button>
            )}
            <span className="mx-1 h-6 w-px bg-white/10" />
            {bell && (
              <button onClick={bell.onClick} title={bell.label} aria-label={bell.label} className="relative grid size-10 place-items-center rounded-full text-fog transition-colors hover:bg-white/[0.06] hover:text-white">
                <Bell className="size-[18px]" strokeWidth={1.7} />
                {bell.dot && <span className="absolute right-2.5 top-2 size-2 rounded-full bg-mint ring-2 ring-ink-900" />}
              </button>
            )}
            {user && (
              <button onClick={user.onClick} title={user.name} className="on-mint grid size-11 shrink-0 place-items-center rounded-full bg-[#dfe9e2] font-display text-[13px] font-semibold shadow-[inset_0_0_0_3px_rgba(255,255,255,.35)]">
                {ini}
              </button>
            )}
          </div>

          {/* tabs en celular y tablet */}
          <div className="sticky z-30 border-b border-white/8 bg-ink-950/75 backdrop-blur-xl lg:hidden" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
            <div className="flex items-center gap-2 px-4 pt-3">
              <div className="on-mint grid size-7 place-items-center rounded-lg bg-[image:var(--accent-grad)] on-mint font-display text-[11px] font-bold">{BRAND.short}</div>
              <div className="font-display text-sm font-semibold">{BRAND.name}</div>
              <div className="ml-auto text-[11px] text-mist">{subtitle}</div>
            </div>
            <div className="scroll-thin flex gap-1 overflow-x-auto px-3 py-2">
              {items.map((it) => (
                <button key={it.id} onClick={() => onChange(it.id)} className={cn('relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium', active === it.id ? 'on-mint' : 'text-mist')}>
                  {active === it.id && <motion.span layoutId={`${layoutKey}-tab`} className="absolute inset-0 rounded-lg bg-[image:var(--accent-grad)] on-mint" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                  <it.icon className="relative size-3.5" />
                  <span className="relative">{it.label}</span>
                  {!!it.badge && <span className={cn('relative rounded px-1.5 text-[10px]', active === it.id ? 'bg-[#0b1a12]/12' : 'bg-white/10')}>{it.badge}</span>}
                </button>
              ))}
            </div>
          </div>

          <div ref={scrollRef} data-glass-clip className="scroll-thin min-h-0 flex-1 lg:overflow-y-auto">
            <div className="mx-auto w-full max-w-[1320px] px-[max(16px,env(safe-area-inset-left,0px))] pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-24 lg:pt-4 xl:px-10">
              {header}
              <AnimatePresence mode="wait">
                <motion.div key={active} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
                  {children}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Título de página grande, como en la referencia: título liviano, bajada y acciones a la derecha. */
export function PageTitle({ title, sub, right, eyebrow }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="num mb-1.5 text-[13px] text-mist">{eyebrow}</div>}
        <h1 className="text-[clamp(2rem,3.4vw,2.75rem)] font-medium leading-[1.05] tracking-[-0.035em]">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[14px] text-mist">{sub}</p>}
      </div>
      {right}
    </div>
  )
}
