/* Componentes base al estilo shadcn/ui (cn + variantes), adaptados a la identidad de la demo. */
import { animate, AnimatePresence, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react'
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { CheckCircle2, ChevronDown, Info, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { registerGlass } from '@/components/shell/LiquidGlass'
import { cn, money, type Currency } from '@/lib/utils'
import type { RequestStatus } from '@/lib/types'

/* ---------------- Button ---------------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type BtnSize = 'sm' | 'md' | 'lg'
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: BtnVariant
  size?: BtnSize
  glowBorder?: boolean
}
const btnBase =
  'relative inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,color,box-shadow,transform,opacity] duration-200 active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap'
const btnVariants: Record<BtnVariant, string> = {
  primary: 'btn-primary text-white',
  secondary: 'bg-white/[0.06] text-white hover:bg-white/10 border border-white/[0.09]',
  ghost: 'text-fog hover:text-white hover:bg-white/8',
  danger: 'bg-alert/15 text-alert border border-alert/30 hover:bg-alert/25',
  outline: 'border border-white/[0.12] text-white hover:border-mint/50 hover:bg-mint/5',
}
const btnSizes: Record<BtnSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ className, variant = 'primary', size = 'md', glowBorder, ...props }, ref) {
  return <button ref={ref} className={cn(btnBase, btnVariants[variant], btnSizes[size], glowBorder && 'grad-border', className)} {...props} />
})

/* ---------------- Glass card con brillo que sigue al mouse ---------------- */
/** Dentro de modales y paneles laterales el vidrio es esmerilado (quedan por encima del canvas). */
export const SolidGlassCtx = createContext(false)

export function Glass({ className, children, as: As = 'div', ...props }: HTMLAttributes<HTMLDivElement> & { as?: 'div' | 'section' | 'article' }) {
  const ref = useRef<HTMLDivElement>(null)
  const solid = useContext(SolidGlassCtx)
  useEffect(() => {
    const el = ref.current
    if (!el || solid) return
    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20
    return registerGlass({ el, radius })
  }, [solid])
  const onMove = (e: React.MouseEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - r.left}px`)
    el.style.setProperty('--my', `${e.clientY - r.top}px`)
    el.style.setProperty('--glow', '1')
  }
  const onLeave = () => ref.current?.style.setProperty('--glow', '0')
  return (
    <As ref={ref} onMouseMove={onMove} onMouseLeave={onLeave} className={cn('glass', solid && 'glass-solid', className)} {...props}>
      {children}
    </As>
  )
}

/* ---------------- Tilt 3D ---------------- */
export function Tilt({ children, className, max = 8 }: { children: ReactNode; className?: string; max?: number }) {
  const reduce = useReducedMotion()
  const x = useMotionValue(0.5)
  const y = useMotionValue(0.5)
  const rx = useSpring(useTransform(y, [0, 1], [max, -max]), { stiffness: 200, damping: 20 })
  const ry = useSpring(useTransform(x, [0, 1], [-max, max]), { stiffness: 200, damping: 20 })
  if (reduce) return <div className={className}>{children}</div>
  return (
    <motion.div
      className={className}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        x.set((e.clientX - r.left) / r.width)
        y.set((e.clientY - r.top) / r.height)
      }}
      onMouseLeave={() => {
        x.set(0.5)
        y.set(0.5)
      }}
    >
      {children}
    </motion.div>
  )
}

/* ---------------- Número animado ---------------- */
export function AnimatedNumber({ value, format, className, duration = 1.1, from = 0 }: { value: number; format: (v: number) => string; className?: string; duration?: number; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const prev = useRef(from)
  const inView = useInView(ref, { once: true, margin: '-20px' })
  const reduce = useReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (reduce) {
      el.textContent = format(value)
      prev.current = value
      return
    }
    if (!inView) return
    const controls = animate(prev.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        el.textContent = format(v)
      },
    })
    prev.current = value
    return () => controls.stop()
  }, [value, inView, reduce, format, duration])
  return (
    <span ref={ref} className={cn('num', className)}>
      {format(reduce ? value : from)}
    </span>
  )
}
export const Money = ({ value, currency = 'USD', className, decimals = 2, from, duration }: { value: number; currency?: Currency; className?: string; decimals?: number; from?: number; duration?: number }) => {
  const f = useCallback((v: number) => money(v, currency, decimals), [currency, decimals])
  return <AnimatedNumber value={value} format={f} className={className} from={from} duration={duration} />
}

/* ---------------- Badges de estado ---------------- */
export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'mint' | 'good' | 'warn' | 'alert'; className?: string }) {
  const tones = {
    neutral: 'bg-white/8 text-fog border-white/10',
    brand: 'bg-brand/15 text-brand-soft border-brand/30',
    mint: 'bg-mint/12 text-mint-soft border-mint/30',
    good: 'bg-good/12 text-good border-good/30',
    warn: 'bg-warn/12 text-warn border-warn/30',
    alert: 'bg-alert/12 text-alert border-alert/30',
  }
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide', tones[tone], className)}>{children}</span>
}
export function StatusBadge({ status }: { status: RequestStatus }) {
  const map = { pendiente: ['warn', 'Pendiente'], aprobada: ['mint', 'Aprobada'], realizada: ['good', 'Realizada'], rechazada: ['alert', 'Rechazada'] } as const
  const [tone, label] = map[status]
  return <Badge tone={tone}>{label}</Badge>
}

/* ---------------- Formularios ---------------- */
export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn('flex flex-col gap-1.5', className)}>
      <span className="text-[12px] font-medium text-fog">{label}</span>
      {children}
      <AnimatePresence initial={false}>
        {error ? (
          <motion.span key="e" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-xs text-alert">
            {error}
          </motion.span>
        ) : hint ? (
          <span className="text-xs text-mist">{hint}</span>
        ) : null}
      </AnimatePresence>
    </label>
  )
}
const inputCls =
  'h-11 w-full rounded-xl border border-white/10 bg-ink-950/60 px-3.5 text-sm text-white placeholder:text-mist/60 outline-none transition focus:border-mint/50 focus:bg-ink-900 focus:ring-2 focus:ring-mint/15'
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} className={cn(inputCls, className)} {...p} />
})
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(inputCls, 'appearance-none pr-9', className)} {...p}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-mist" />
    </div>
  )
}

/* ---------------- Modal que crece desde el botón que lo abre ---------------- */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  origin,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  origin?: { x: number; y: number } | null
  className?: string
}) {
  const id = useId()
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1000
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const ox = origin ? origin.x - vw / 2 : 0
  const oy = origin ? origin.y - vh / 2 : 20
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={id}
            initial={{ opacity: 0, scale: 0.2, x: ox, y: oy }}
            animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className={cn('glass glass-solid relative max-h-[90vh] w-full max-w-lg overflow-y-auto scroll-thin p-6', className)}
          >
            <button onClick={onClose} className="absolute right-4 top-4 rounded-lg p-1.5 text-mist hover:bg-white/10 hover:text-white" aria-label="Cerrar">
              <X className="size-4" />
            </button>
            <h3 id={id} className="pr-8 text-xl font-semibold">
              {title}
            </h3>
            {description && <p className="mt-1.5 text-sm text-mist">{description}</p>}
            <div className="mt-5">
              <SolidGlassCtx.Provider value={true}>{children}</SolidGlassCtx.Provider>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ---------------- Drawer lateral ---------------- */
export function Drawer({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title: string }) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open, onClose])
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm" onClick={onClose} />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 300, damping: 34 }}
            className="absolute right-0 top-0 h-full w-full max-w-2xl overflow-y-auto scroll-thin border-l border-white/10 bg-ink-900/95 p-6 backdrop-blur-xl"
          >
            <div className="mb-6 flex items-center justify-between gap-4">
              <h3 className="text-2xl font-semibold">{title}</h3>
              <button onClick={onClose} className="rounded-lg p-2 text-mist hover:bg-white/10 hover:text-white" aria-label="Cerrar">
                <X className="size-5" />
              </button>
            </div>
            <SolidGlassCtx.Provider value={true}>{children}</SolidGlassCtx.Provider>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ---------------- Toasts ---------------- */
interface ToastItem {
  id: number
  title: string
  body?: string
  tone: 'good' | 'info'
}
const ToastCtx = createContext<(t: Omit<ToastItem, 'id' | 'tone'> & { tone?: ToastItem['tone'] }) => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id' | 'tone'> & { tone?: ToastItem['tone'] }) => {
    const id = Date.now() + Math.random()
    setItems((s) => [...s, { id, tone: 'good', ...t }])
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4200)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-24 left-1/2 z-[100] flex w-[min(92vw,400px)] -translate-x-1/2 flex-col gap-2 sm:bottom-auto sm:top-6 sm:left-auto sm:right-6 sm:translate-x-0">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40 }}
              className="glass glass-solid pointer-events-auto flex gap-3 p-4"
            >
              {t.tone === 'good' ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-good" /> : <Info className="mt-0.5 size-5 shrink-0 text-mint" />}
              <div>
                <div className="text-sm font-semibold">{t.title}</div>
                {t.body && <div className="mt-0.5 text-xs text-fog">{t.body}</div>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}
/** Para lo que no está en la demo */
export function useNotYet() {
  const toast = useToast()
  return (what?: string) => toast({ title: 'Disponible en la versión final', body: what ? `${what} se simula en esta demo.` : 'Esta función se simula en esta demo.', tone: 'info' })
}

/* ---------------- Varios ---------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton', className)} />
}

export function Progress({ value, className, tone = 'grad' }: { value: number; className?: string; tone?: 'grad' | 'alert' | 'good' }) {
  const reduce = useReducedMotion()
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-white/8', className)}>
      <motion.div
        className={cn('h-full rounded-full', tone === 'grad' && 'bg-[image:var(--accent-grad)] on-mint', tone === 'alert' && 'bg-alert', tone === 'good' && 'bg-good')}
        style={{ originX: 0 }}
        initial={{ scaleX: reduce ? value / 100 : 0 }}
        whileInView={{ scaleX: Math.min(1, value / 100) }}
        viewport={{ once: true }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
      />
    </div>
  )
}

export function Stagger({ children, className, delay = 0.06 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: delay } } }}>
      {children}
    </motion.div>
  )
}
export const itemV = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const } },
}
export const Item = ({ children, className }: { children: ReactNode; className?: string }) => (
  <motion.div variants={itemV} className={className}>
    {children}
  </motion.div>
)

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const ini = name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
  return (
    <div
      className={cn('grid shrink-0 place-items-center rounded-full font-display font-semibold text-[#0b1a12]', className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: 'linear-gradient(160deg, #e3ece6, #b9dcc6)', boxShadow: 'inset 0 0 0 2px rgba(255,255,255,.35)' }}
    >
      {ini}
    </div>
  )
}

export function SectionHead({ eyebrow, title, desc, right }: { eyebrow?: string; title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mb-1.5 text-[13px] text-mist">{eyebrow}</div>}
        <h2 className="text-[clamp(1.9rem,3.2vw,2.6rem)] font-medium leading-[1.05] tracking-[-0.035em]">{title}</h2>
        {desc && <p className="mt-2 max-w-2xl text-[14px] text-mist">{desc}</p>}
      </div>
      {right}
    </div>
  )
}

export function Shake({ trigger, children }: { trigger: number; children: ReactNode }) {
  return (
    <motion.div key={trigger} animate={trigger ? { x: [0, -9, 8, -6, 4, 0] } : {}} transition={{ duration: 0.38 }}>
      {children}
    </motion.div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  layoutId,
  className,
  variant = 'pill',
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  layoutId: string
  className?: string
  /** pill: píldora menta sobre un riel; tabs: pestañas con subrayado */
  variant?: 'pill' | 'tabs'
}) {
  if (variant === 'tabs')
    return (
      <div className={cn('scroll-thin flex gap-1 overflow-x-auto border-b border-white/[0.08]', className)}>
        {options.map((o) => (
          <button key={o.value} onClick={() => onChange(o.value)} className={cn('relative shrink-0 px-3 pb-3 pt-1 text-[13px] font-medium transition-colors', value === o.value ? 'text-white' : 'text-mist hover:text-fog')}>
            {o.label}
            {value === o.value && <motion.span layoutId={layoutId} className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-mint" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          </button>
        ))}
      </div>
    )
  return (
    <div className={cn('inline-flex rounded-[12px] border border-white/[0.08] bg-white/[0.03] p-1', className)}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={cn('relative rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors', value === o.value ? 'on-mint' : 'text-fog hover:text-white')}>
          {value === o.value && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-[9px] bg-[image:var(--accent-grad)] on-mint shadow-[inset_0_1px_0_rgba(255,255,255,.5)]" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------------- Sparkline (mini gráfico de tendencia) ---------------- */
export function Sparkline({ data, className, width = 92, height = 34, tone = 'mint' }: { data: number[]; className?: string; width?: number; height?: number; tone?: 'mint' | 'warm' | 'alert' }) {
  const id = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  if (data.length < 2) return null
  const min = Math.min(...data)
  const max = Math.max(...data)
  const span = max - min || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * width, height - 3 - ((v - min) / span) * (height - 8)] as const)
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  const color = tone === 'warm' ? '#e3cf8f' : tone === 'alert' ? '#f08a80' : '#8fdcaa'
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn('overflow-visible', className)} aria-hidden>
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.28} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sp-${id})`} />
      <motion.path d={line} fill="none" stroke={color} strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.2 }} />
    </svg>
  )
}

/* ---------------- Tarjeta KPI: ícono + etiqueta, número grande, bajada y sparkline ---------------- */
export function KpiCard({
  icon: Icon,
  label,
  children,
  sub,
  spark,
  tone = 'default',
  className,
  footer,
  onClick,
}: {
  icon: typeof Info
  label: string
  children: ReactNode
  sub?: ReactNode
  spark?: number[]
  tone?: 'default' | 'warm' | 'alert' | 'accent'
  className?: string
  footer?: ReactNode
  onClick?: () => void
}) {
  const body = (
    <Glass className={cn('flex h-full flex-col gap-3 p-5', tone === 'warm' && 'tint-warm', tone === 'alert' && 'tint-alert', tone === 'accent' && 'grad-border', onClick && 'transition-transform hover:-translate-y-0.5', className)}>
      <div className="flex items-center gap-2 text-[13px] text-fog">
        <Icon className={cn('size-[15px]', tone === 'alert' ? 'text-alert' : tone === 'warm' ? 'text-[#e3cf8f]' : 'text-mist')} strokeWidth={1.7} />
        <span className="truncate">{label}</span>
      </div>
      <div className="font-display text-[clamp(1.45rem,1.9vw,1.85rem)] font-medium leading-none tracking-[-0.02em]">{children}</div>
      <div className="mt-auto flex items-end justify-between gap-3">
        {sub && <div className="min-w-0 text-[12px] leading-snug text-mist">{sub}</div>}
        {spark && <Sparkline data={spark} tone={tone === 'warm' ? 'warm' : tone === 'alert' ? 'alert' : 'mint'} className="ml-auto shrink-0" />}
      </div>
      {footer}
    </Glass>
  )
  if (!onClick) return body
  return (
    <button onClick={onClick} className="block h-full w-full text-left">
      {body}
    </button>
  )
}
