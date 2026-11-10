import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  ArrowDownToLine,
  ArrowUpRight,
  BadgeDollarSign,
  CalendarClock,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Info,
  LayoutGrid,
  Lock,
  LogOut,
  PiggyBank,
  Repeat2,
  ScrollText,
  Send,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { BRAND } from '@/config'
import { useDemo } from '@/store/store'
import { AppLayout, type NavItem } from '@/components/shell/AppLayout'
import { AreaTrend, BarsMonthly, DoubleBars } from '@/components/charts'
import { Avatar, Badge, Button, Field, Glass, Input, Item, Modal, Money, Progress, SectionHead, Select, Shake, Skeleton, Stagger, StatusBadge, useNotYet, useToast } from '@/components/ui'
import { cn, fdate, money, monthName, parseISO, pct } from '@/lib/utils'
import type { MovementType } from '@/lib/types'
import type { MonthReport } from '@/lib/ledger'
import { useClientData } from './useClientData'

type Sec = 'resumen' | 'movimientos' | 'reportes' | 'contrato' | 'solicitudes'

export function ClientArea() {
  const { clientLoggedIn } = useDemo()
  return clientLoggedIn ? <Portal /> : <Login />
}

/* ---------------- Login ---------------- */
function Login() {
  const { setClientLoggedIn, setRole, data, demoClientId } = useDemo()
  const client = data.clients.find((c) => c.id === demoClientId)!
  const [email, setEmail] = useState(client.email)
  const [pass, setPass] = useState('demo2026')
  const [loading, setLoading] = useState(false)
  const ease = [0.16, 1, 0.3, 1] as const
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <motion.aside
        initial={{ clipPath: 'inset(0 100% 0 0)' }}
        animate={{ clipPath: 'inset(0 0% 0 0)' }}
        transition={{ duration: 1.1, ease: [0.76, 0, 0.24, 1] }}
        className="on-dark relative hidden overflow-hidden bg-[#0a1628] p-12 lg:flex lg:flex-col lg:justify-between"
      >
        <div className="sidebar-glow" />
        <svg className="absolute inset-x-0 bottom-0 h-[55%] w-full" viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden>
          {[0, 1, 2].map((k) => (
            <motion.path
              key={k}
              d={`M0 ${250 - k * 40} C 120 ${230 - k * 40}, 180 ${170 - k * 30}, 300 ${180 - k * 45} S 480 ${90 - k * 30}, 600 ${60 - k * 20}`}
              fill="none"
              stroke="#6fd3a8"
              strokeOpacity={0.5 - k * 0.14}
              strokeWidth={1.5}
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 2.2, delay: 0.6 + k * 0.25, ease: [0.65, 0, 0.35, 1] }}
            />
          ))}
        </svg>
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6, duration: 0.9, ease }} className="relative flex items-center gap-2.5">
          <div className="grid size-10 place-items-center rounded-xl bg-[image:var(--accent-grad)] font-display text-sm font-bold">{BRAND.short}</div>
          <div className="font-display text-lg font-semibold">{BRAND.name}</div>
        </motion.div>
        <div className="relative max-w-lg">
          <motion.p initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 1, ease }} className="font-display text-4xl font-semibold leading-tight tracking-tight">
            Todo tu contrato, <span className="serif text-[1.1em] text-[#6fd3a8]">claro</span> y al día.
          </motion.p>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1, duration: 1 }} className="mt-4 text-fog">
            Rendimiento de cada cierre, movimientos con comprobante y solicitudes en un solo lugar.
          </motion.p>
        </div>
      </motion.aside>
      <div className="grid place-items-center px-4 py-16">
        <motion.div initial={{ opacity: 0, y: 24, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.9, delay: 0.3, ease }} className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="on-dark grid size-10 place-items-center rounded-xl bg-[image:var(--accent-grad)] font-display text-sm font-bold">{BRAND.short}</div>
            <div className="leading-tight">
              <div className="font-display font-semibold">{BRAND.name}</div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">Portal de clientes</div>
            </div>
          </div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mint-soft">Portal de clientes</div>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">Ingresá a tu cuenta</h1>
          <p className="mt-2 text-sm text-mist">En esta demo cualquier dato entra.</p>
          <form
            className="mt-8 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              setLoading(true)
              setTimeout(() => setClientLoggedIn(true), 900)
            }}
          >
            <Field label="Correo">
              <Input id="login-email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Contraseña">
              <Input id="login-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} />
            </Field>
            <Button type="submit" size="lg" className="mt-2" disabled={loading}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <motion.span className="size-4 rounded-full border-2 border-white/30 border-t-white" animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }} /> Verificando
                </span>
              ) : (
                'Ingresar'
              )}
            </Button>
            <button type="button" onClick={() => setRole('visitante')} className="text-sm text-mist hover:text-white">
              Volver al sitio
            </button>
          </form>
        </motion.div>
      </div>
    </div>
  )
}

/* ---------------- Portal ---------------- */
function Portal() {
  const { demoClientId, setClientLoggedIn } = useDemo()
  const d = useClientData(demoClientId)
  const [sec, setSec] = useState<Sec>('resumen')
  const pending = d.requests.filter((r) => r.status === 'pendiente' || r.status === 'aprobada').length
  const items: NavItem<Sec>[] = [
    { id: 'resumen', label: 'Resumen', icon: LayoutGrid },
    { id: 'movimientos', label: 'Movimientos', icon: History },
    { id: 'reportes', label: 'Reportes', icon: FileText },
    { id: 'contrato', label: 'Contrato', icon: ScrollText },
    { id: 'solicitudes', label: 'Solicitudes', icon: Send, badge: pending },
  ]
  return (
    <AppLayout
      items={items}
      active={sec}
      onChange={setSec}
      layoutKey="client"
      subtitle="Portal de clientes"
      footer={
        <div className="flex items-center gap-3 rounded-xl border border-white/8 p-3">
          <Avatar name={d.client.name} size={34} />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold">{d.client.name}</div>
            <div className="truncate text-[11px] text-mist">{d.contract.number}</div>
          </div>
          <button onClick={() => setClientLoggedIn(false)} className="rounded-lg p-1.5 text-mist hover:bg-white/10 hover:text-white" title="Salir">
            <LogOut className="size-4" />
          </button>
        </div>
      }
      header={
        <div className="mb-6 flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-sm text-mist">Hola,</div>
              <h1 className="text-3xl font-bold sm:text-4xl">{d.client.name.split(' ')[0]}</h1>
            </div>
            <Badge tone="mint">
              <CalendarClock className="size-3" /> Último cierre {d.last ? fdate(d.last.close.date) : ''}
            </Badge>
          </div>
          <div className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-fog">
            <Lock className="mt-0.5 size-4 shrink-0 text-mint" />
            <span>
              Tu capital se puede retirar al vencimiento del contrato, el <span className="num font-semibold text-white">{fdate(d.contract.maturity)}</span>. Todos los meses podés retirar el rendimiento disponible.
            </span>
          </div>
        </div>
      }
    >
      {sec === 'resumen' && <Resumen goto={setSec} />}
      {sec === 'movimientos' && <Movimientos />}
      {sec === 'reportes' && <Reportes />}
      {sec === 'contrato' && <Contrato />}
      {sec === 'solicitudes' && <Solicitudes />}
    </AppLayout>
  )
}

function useFirstLoad(ms = 550) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setReady(true), ms)
    return () => clearTimeout(t)
  }, [ms])
  return ready
}

function Stat({ label, icon: Icon, children, sub, className, accent }: { label: string; icon: typeof Wallet; children: ReactNode; sub?: ReactNode; className?: string; accent?: boolean }) {
  return (
    <Glass className={cn('flex h-full flex-col justify-between gap-4 p-5', accent && 'grad-border', className)}>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">{label}</span>
        <Icon className="size-4 text-mist" strokeWidth={1.8} />
      </div>
      <div>
        {children}
        {sub && <div className="mt-1.5 text-xs text-mist">{sub}</div>}
      </div>
    </Glass>
  )
}

function Resumen({ goto }: { goto: (s: Sec) => void }) {
  const { demoClientId } = useDemo()
  const d = useClientData(demoClientId)
  const ready = useFirstLoad()
  if (!ready)
    return (
      <div className="grid gap-3 md:grid-cols-4">
        <Skeleton className="h-40 md:col-span-2 md:row-span-2 md:h-auto" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="h-72 md:col-span-4" />
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <Stagger className="grid gap-3 md:grid-cols-4">
        <Item className="md:col-span-2 md:row-span-2">
          <Stat label="Capital invertido" icon={PiggyBank} accent sub={`Contrato ${d.contract.number}`}>
            <Money value={d.balance.capital} className="block font-display text-[clamp(2.2rem,5vw,3.6rem)] font-bold leading-none" />
            <div className="mt-5">
              <div className="mb-2 flex justify-between text-xs text-mist">
                <span>Plazo del contrato</span>
                <span className="num">
                  {Math.round(d.progress.pct)}% · faltan {d.progress.daysLeft} días
                </span>
              </div>
              <Progress value={d.progress.pct} />
              <div className="mt-2 flex justify-between text-[11px] text-mist">
                <span className="num">{fdate(d.contract.start)}</span>
                <span className="num">Vence {fdate(d.contract.maturity)}</span>
              </div>
            </div>
          </Stat>
        </Item>
        <Item>
          <Stat label="Último mes" icon={TrendingUp} sub={d.last ? `${pct(d.last.rate)} en ${monthName(d.last.close.date)}` : ''}>
            <Money value={d.last?.rendimiento ?? 0} className="block font-display text-2xl font-bold text-good" />
          </Stat>
        </Item>
        <Item>
          <Stat label="Rendimiento acumulado" icon={BadgeDollarSign} sub="Desde el inicio del contrato">
            <Money value={d.balance.rendAcum} className="block font-display text-2xl font-bold" />
          </Stat>
        </Item>
        <Item>
          <Stat label="Disponible para retirar" icon={Wallet} sub={d.reserved > 0 ? `${money(d.reserved)} ya solicitados` : 'Rendimiento no retirado'}>
            <Money value={d.available} className="block font-display text-2xl font-bold text-mint-soft" />
          </Stat>
        </Item>
        <Item>
          <Glass className="flex h-full flex-col justify-between gap-3 p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">Modalidad</span>
            <div className="font-display text-2xl font-bold capitalize">{d.contract.modality}</div>
            <Button size="sm" variant="outline" onClick={() => goto('solicitudes')}>
              Hacer una solicitud <ArrowUpRight className="size-3.5" />
            </Button>
          </Glass>
        </Item>
      </Stagger>

      <div className="grid gap-3 lg:grid-cols-5">
        <Glass className="p-5 lg:col-span-3">
          <ChartHead title="Evolución del capital" sub="Capital al cierre de cada mes" />
          <AreaTrend data={d.series} dataKey="capital" name="Capital" id="cli-cap" height={250} />
        </Glass>
        <Glass className="p-5 lg:col-span-2">
          <ChartHead title="Rendimiento de cada mes" sub="El mes más alto, resaltado" />
          <BarsMonthly data={d.series} dataKey="rendimiento" name="Rendimiento" height={250} />
        </Glass>
      </div>
      <Glass className="p-5">
        <ChartHead title="Retirado contra reinvertido" sub="Qué hiciste con el rendimiento de cada mes" />
        <DoubleBars data={d.series} a={{ key: 'reinvertido', name: 'Reinvertido', color: '#0b6b4f' }} b={{ key: 'retirado', name: 'Retirado', color: '#2f4a6b' }} height={230} />
      </Glass>
    </div>
  )
}

export function ChartHead({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-semibold">{title}</h3>
        {sub && <p className="text-xs text-mist">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/* ---------------- Movimientos ---------------- */
export const TYPE_LABEL: Record<MovementType, string> = { deposito: 'Depósito', aporte: 'Aporte', rendimiento: 'Rendimiento', reinversion: 'Reinversión', retiro: 'Retiro', ajuste: 'Ajuste' }
export const TYPE_TONE: Record<MovementType, 'brand' | 'mint' | 'good' | 'neutral' | 'warn'> = { deposito: 'brand', aporte: 'brand', rendimiento: 'good', reinversion: 'mint', retiro: 'neutral', ajuste: 'warn' }

function Movimientos() {
  const { demoClientId, today } = useDemo()
  const d = useClientData(demoClientId)
  const notYet = useNotYet()
  const toast = useToast()
  const [period, setPeriod] = useState('todo')
  const [type, setType] = useState<'todos' | MovementType>('todos')
  const rows = useMemo(() => {
    const t = parseISO(today)
    const from = (months: number) => new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - months, t.getUTCDate())).toISOString().slice(0, 10)
    return d.movements.filter((m) => {
      if (type !== 'todos' && m.type !== type) return false
      if (period === '3m' && m.date < from(3)) return false
      if (period === '6m' && m.date < from(6)) return false
      if (period === '2026' && !m.date.startsWith('2026')) return false
      return true
    })
  }, [d.movements, period, type, today])
  return (
    <div>
      <SectionHead
        title="Historial de movimientos"
        desc="Todos los movimientos de tu contrato. Los saldos se calculan a partir de esta lista."
        right={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => notYet('La descarga en PDF')}>
              <Download className="size-3.5" /> Descargar PDF
            </Button>
            <Button variant="secondary" size="sm" onClick={() => toast({ title: 'Preparamos tu Excel', body: `${rows.length} movimientos. La descarga se simula en esta demo.`, tone: 'info' })}>
              <FileSpreadsheet className="size-3.5" /> Descargar Excel
            </Button>
          </div>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <Field label="Período">
          <Select id="mov-period" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="todo">Todo el contrato</option>
            <option value="3m">Últimos 3 meses</option>
            <option value="6m">Últimos 6 meses</option>
            <option value="2026">Año 2026</option>
          </Select>
        </Field>
        <Field label="Tipo">
          <Select id="mov-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="todos">Todos</option>
            {Object.entries(TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <MovementsTable rows={rows} />
    </div>
  )
}

export function MovementsTable({ rows, compact }: { rows: ReturnType<typeof useClientData>['movements']; compact?: boolean }) {
  return (
    <Glass className="overflow-hidden">
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b border-white/8 text-left text-[11px] uppercase tracking-wider text-mist">
              <th className="px-5 py-3 font-semibold">Fecha</th>
              <th className="px-3 py-3 font-semibold">Tipo</th>
              {!compact && <th className="px-3 py-3 font-semibold">Detalle</th>}
              <th className="px-3 py-3 text-right font-semibold">Monto</th>
              <th className="px-5 py-3 text-right font-semibold">Estado</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {rows.map((m) => {
                const neutral = m.type === 'reinversion'
                return (
                  <motion.tr key={m.id} layout initial={{ opacity: 0, backgroundColor: 'rgba(52,211,153,0.12)' }} animate={{ opacity: 1, backgroundColor: 'rgba(0,0,0,0)' }} transition={{ duration: 0.8 }} className="border-b border-white/5 last:border-0 hover:bg-white/[0.03]">
                    <td className="num px-5 py-3 text-fog">{fdate(m.date)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={TYPE_TONE[m.type]}>{TYPE_LABEL[m.type]}</Badge>
                    </td>
                    {!compact && <td className="px-3 py-3 text-mist">{m.note}</td>}
                    <td className={cn('num px-3 py-3 text-right font-semibold', neutral ? 'text-fog' : m.amount >= 0 ? 'text-white' : 'text-fog')}>
                      {neutral ? `${money(m.amount)} al capital` : `${m.amount >= 0 ? '+' : '−'} ${money(Math.abs(m.amount))}`}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Badge tone="good">Realizado</Badge>
                    </td>
                  </motion.tr>
                )
              })}
            </AnimatePresence>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-10 text-center text-mist">
                  No hay movimientos con esos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Glass>
  )
}

/* ---------------- Reportes ---------------- */
function Reportes() {
  const { demoClientId } = useDemo()
  const d = useClientData(demoClientId)
  const [open, setOpen] = useState<MonthReport | null>(null)
  const list = [...d.reports].reverse()
  return (
    <div>
      <SectionHead title="Reportes mensuales" desc="Cada 29 publicamos el cierre del mes. Abrí cualquier reporte para ver el detalle." />
      <Stagger className="grid gap-2">
        {list.map((r, i) => (
          <Item key={r.close.id}>
            <Glass className={cn('flex flex-wrap items-center gap-4 p-4 sm:p-5', i === 0 && 'grad-border')}>
              <div className="grid size-11 place-items-center rounded-xl border border-white/10 bg-white/5">
                <FileText className="size-5 text-brand-soft" strokeWidth={1.6} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-semibold capitalize">
                  {monthName(r.close.date)} {i === 0 && <Badge tone="mint">Nuevo</Badge>}
                </div>
                <div className="num text-xs text-mist">Cierre del {fdate(r.close.date)}</div>
              </div>
              <div className="text-right">
                <div className="num font-semibold text-good">+ {money(r.rendimiento)}</div>
                <div className="num text-xs text-mist">{pct(r.rate)}</div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setOpen(r)}>
                Ver reporte
              </Button>
            </Glass>
          </Item>
        ))}
      </Stagger>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `Reporte de ${monthName(open.close.date)}` : ''} className="max-w-2xl">
        {open && <ReportPaper r={open} />}
      </Modal>
    </div>
  )
}

function ReportPaper({ r }: { r: MonthReport }) {
  const { demoClientId } = useDemo()
  const d = useClientData(demoClientId)
  const notYet = useNotYet()
  const rows: [string, number, boolean?][] = [
    ['Capital al inicio del período', r.capitalInicio],
    ['Aportes del período', r.aportes],
    [`Rendimiento del mes (${pct(r.rate)})`, r.rendimiento, true],
    ['Reinvertido al capital', r.reinvertido],
    ['Retirado en el período', -r.retirado],
    ...(r.ajustes ? ([['Ajustes', r.ajustes]] as [string, number][]) : []),
  ]
  return (
    <div>
      <div className="rounded-xl bg-[#f6f8f7] p-6 text-[#0b1f18] sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#0b1f18]/10 pb-4">
          <div>
            <div className="font-display text-lg font-bold">{BRAND.name}</div>
            <div className="text-xs text-[#4b5f57]">Reporte mensual de cierre</div>
          </div>
          <div className="num text-right text-xs text-[#4b5f57]">
            Cierre {fdate(r.close.date)}
            <br />
            Contrato {d.contract.number}
          </div>
        </div>
        <div className="mt-4 grid gap-1 text-sm">
          <div>
            <span className="text-[#4b5f57]">Titular: </span>
            <span className="font-semibold">{d.client.name}</span>
          </div>
          <div>
            <span className="text-[#4b5f57]">Modalidad del mes: </span>
            <span className="font-semibold capitalize">{r.modality}</span>
          </div>
        </div>
        <table className="mt-5 w-full text-sm">
          <tbody>
            {rows.map(([l, v, hi]) => (
              <tr key={l} className="border-b border-[#0b1f18]/8">
                <td className="py-2">{l}</td>
                <td className={cn('num py-2 text-right font-semibold', hi && 'text-[#047857]')}>{money(v)}</td>
              </tr>
            ))}
            <tr>
              <td className="pt-3 font-bold">Capital al cierre</td>
              <td className="num pt-3 text-right font-bold">{money(r.capitalFin)}</td>
            </tr>
            <tr>
              <td className="py-1 text-[#4b5f57]">Disponible para retirar</td>
              <td className="num py-1 text-right text-[#4b5f57]">{money(r.disponibleFin)}</td>
            </tr>
            <tr>
              <td className="py-1 text-[#4b5f57]">Rendimiento acumulado del contrato</td>
              <td className="num py-1 text-right text-[#4b5f57]">{money(r.rendAcum)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-5 text-[11px] leading-relaxed text-[#4b5f57]">
          Publicado por {r.close.publishedBy} el {fdate(r.close.publishedAt)}. El capital se puede retirar al vencimiento del contrato ({fdate(d.contract.maturity)}). Documento de ejemplo generado para la demo.
        </p>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" size="sm" onClick={() => notYet('El reporte en PDF')}>
          <Download className="size-3.5" /> Descargar PDF
        </Button>
      </div>
    </div>
  )
}

/* ---------------- Contrato ---------------- */
function ContractCard() {
  const { demoClientId } = useDemo()
  const d = useClientData(demoClientId)
  const reduce = useReducedMotion()
  const rx = useSpring(useMotionValue(0), { stiffness: 150, damping: 18 })
  const ry = useSpring(useMotionValue(0), { stiffness: 150, damping: 18 })
  const [glare, setGlare] = useState({ x: 50, y: 30 })
  useEffect(() => {
    if (reduce) return
    // giro del celular
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return
      rx.set(Math.max(-12, Math.min(12, (e.beta - 45) / 3)))
      ry.set(Math.max(-12, Math.min(12, e.gamma / 3)))
    }
    window.addEventListener('deviceorientation', onOrient)
    return () => window.removeEventListener('deviceorientation', onOrient)
  }, [reduce, rx, ry])
  return (
    <div style={{ perspective: 1000 }} className="mx-auto w-full max-w-md">
      <motion.div
        style={reduce ? undefined : { rotateX: rx, rotateY: ry }}
        onMouseMove={(e) => {
          if (reduce) return
          const r = e.currentTarget.getBoundingClientRect()
          const x = (e.clientX - r.left) / r.width
          const y = (e.clientY - r.top) / r.height
          ry.set((x - 0.5) * 20)
          rx.set((0.5 - y) * 16)
          setGlare({ x: x * 100, y: y * 100 })
        }}
        onMouseLeave={() => {
          rx.set(0)
          ry.set(0)
        }}
        className="on-dark grad-border relative aspect-[1.6/1] text-white overflow-hidden rounded-2xl p-6 shadow-[0_20px_40px_-20px_rgba(15,27,45,.45)]"
      >
        <div className="absolute inset-0 bg-[linear-gradient(135deg,#052e22_0%,#0a2a20_40%,#062a24_100%)]" />
        <div className="absolute -right-16 -top-20 size-64 rounded-full bg-brand/40 blur-3xl" />
        <div className="absolute -bottom-24 -left-10 size-64 rounded-full bg-mint/30 blur-3xl" />
        <div className="absolute inset-0 opacity-60 mix-blend-overlay" style={{ background: `radial-gradient(circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,.55), transparent 45%)` }} />
        <div className="relative flex h-full flex-col justify-between">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-display text-lg font-semibold">{BRAND.name}</div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/60">Contrato de inversión</div>
            </div>
            <div className="h-8 w-11 rounded-md bg-[linear-gradient(135deg,#fde68a,#d4af37_45%,#a16207)] opacity-90" />
          </div>
          <div className="num font-display text-xl tracking-[0.12em] sm:text-2xl">{d.contract.number}</div>
          <div className="flex items-end justify-between gap-4 text-xs">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/60">Titular</div>
              <div className="font-semibold uppercase tracking-wide">{d.client.name}</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-white/60">Vence</div>
              <div className="num font-semibold">{fdate(d.contract.maturity)}</div>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function Contrato() {
  const { demoClientId } = useDemo()
  const d = useClientData(demoClientId)
  const toast = useToast()
  const rows: [string, ReactNode][] = [
    ['Número', d.contract.number],
    ['Inicio', fdate(d.contract.start)],
    ['Duración', `${d.contract.months} meses`],
    ['Vencimiento', fdate(d.contract.maturity)],
    ['Moneda', 'Dólares (USD)'],
    ['Capital inicial', money(d.contract.initialCapital)],
    ['Aportes adicionales', money(d.balance.aportado - d.contract.initialCapital)],
    ['Modalidad actual', <span className="capitalize">{d.contract.modality}</span>],
    ['Firmado', `${fdate(d.contract.signedAt)} ${d.contract.signedAt.slice(11, 16)} · IP ${d.contract.signedIp}`],
  ]
  return (
    <div>
      <SectionHead title="Tu contrato" desc="Pasá el mouse sobre la tarjeta, o girá el celular." />
      <div className="grid items-center gap-8 lg:grid-cols-[1fr_1fr]">
        <ContractCard />
        <Glass className="p-6">
          <div className="flex flex-col">
            {rows.map(([l, v]) => (
              <div key={l} className="flex flex-wrap justify-between gap-2 border-b border-white/6 py-2.5 text-sm last:border-0">
                <span className="text-mist">{l}</span>
                <span className="num text-right font-semibold">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <div className="mb-2 flex justify-between text-xs text-mist">
              <span>Plazo transcurrido</span>
              <span className="num">{Math.round(d.progress.pct)}%</span>
            </div>
            <Progress value={d.progress.pct} />
          </div>
          <Button className="mt-6 w-full" variant="secondary" onClick={() => toast({ title: 'Contrato firmado', body: `${d.contract.number}.pdf. La descarga se simula en esta demo.`, tone: 'info' })}>
            <ArrowDownToLine className="size-4" /> Descargar contrato firmado
          </Button>
        </Glass>
      </div>
    </div>
  )
}

/* ---------------- Solicitudes ---------------- */
type ModalKind = 'deposito' | 'retiro' | 'modalidad' | null

function Solicitudes() {
  const { demoClientId, createRequest } = useDemo()
  const d = useClientData(demoClientId)
  const toast = useToast()
  const [open, setOpen] = useState<ModalKind>(null)
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null)
  const [amount, setAmount] = useState('')
  const [shake, setShake] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const openFrom = (k: ModalKind) => (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
    setAmount('')
    setErr(null)
    setOpen(k)
  }
  const parsed = Number(amount.replace(/\./g, '').replace(',', '.')) || 0
  const close = () => setOpen(null)
  const otherModality = d.contract.modality === 'retirar' ? 'reinvertir' : 'retirar'
  const pendingModality = d.requests.some((r) => r.kind === 'modalidad' && (r.status === 'pendiente' || r.status === 'aprobada'))

  const submitRetiro = () => {
    if (parsed <= 0) {
      setErr('Ingresá un monto.')
      setShake((s) => s + 1)
      return
    }
    if (parsed > d.available) {
      setErr(`Podés retirar hasta ${money(d.available)}. El capital se retira recién al vencimiento del contrato.`)
      setShake((s) => s + 1)
      return
    }
    createRequest({ clientId: demoClientId, kind: 'retiro', amount: parsed })
    toast({ title: 'Solicitud enviada', body: `Retiro de ${money(parsed)}. Te avisamos cuando un socio lo apruebe.` })
    close()
  }

  return (
    <div>
      <SectionHead title="Solicitudes" desc="Pedí depósitos, retiros del rendimiento o un cambio de modalidad. Un socio aprueba cada pedido y adjunta el comprobante." />
      <div className="grid gap-3 sm:grid-cols-3">
        <ActionCard icon={ArrowDownToLine} title="Depositar" text="Sumá capital a tu contrato actual." onClick={openFrom('deposito')} />
        <ActionCard icon={Wallet} title="Retirar rendimiento" text={`Disponible: ${money(d.available)}`} onClick={openFrom('retiro')} highlight />
        <ActionCard icon={Repeat2} title="Cambiar modalidad" text={`Hoy: ${d.contract.modality === 'retirar' ? 'Retirar' : 'Reinvertir'}`} onClick={openFrom('modalidad')} />
      </div>

      <h3 className="mb-3 mt-10 text-lg font-semibold">Tus solicitudes</h3>
      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false}>
          {d.requests.map((r) => (
            <motion.div key={r.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
              <Glass className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">
                    {r.kind === 'retiro' ? 'Retiro de rendimiento' : r.kind === 'deposito' ? 'Depósito' : `Cambio de modalidad a ${r.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'}`}
                  </div>
                  <div className="num text-xs text-mist">
                    Pedida el {fdate(r.createdAt)}
                    {r.doneAt && ` · realizada el ${fdate(r.doneAt)}`}
                    {r.receipt && ` · ${r.receipt}`}
                  </div>
                  {r.reason && <div className="mt-1 text-xs text-alert/90">Motivo: {r.reason}</div>}
                </div>
                {r.amount != null && <div className="num font-semibold">{money(r.amount)}</div>}
                <StatusBadge status={r.status} />
              </Glass>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <Modal open={open === 'retiro'} onClose={close} origin={origin} title="Retirar rendimiento" description="Solo se puede retirar el rendimiento disponible. El capital vuelve al vencimiento del contrato.">
        <div className="mb-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <span className="text-sm text-fog">Disponible para retirar</span>
          <span className="num font-display text-lg font-semibold text-mint-soft">{money(d.available)}</span>
        </div>
        <Shake trigger={shake}>
          <Field label="Monto a retirar (USD)" error={err}>
            <Input
              id="ret-amount"
              autoFocus
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d.,]/g, ''))
                setErr(null)
              }}
              className={cn('num text-lg', err && 'border-alert/60 focus:border-alert/60 focus:ring-alert/20')}
            />
          </Field>
        </Shake>
        <button className="mt-2 text-xs font-semibold text-mint-soft hover:underline" onClick={() => setAmount(d.available.toLocaleString('es-AR', { minimumFractionDigits: 2 }))}>
          Retirar todo lo disponible
        </button>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button onClick={submitRetiro}>Solicitar retiro</Button>
        </div>
      </Modal>

      <Modal open={open === 'deposito'} onClose={close} origin={origin} title="Depositar" description="El aporte se suma a tu contrato actual y mantiene su vencimiento.">
        <Field label="Monto a depositar (USD)" error={err}>
          <Input id="dep-amount" autoFocus inputMode="decimal" placeholder="0,00" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^\d.,]/g, '')); setErr(null) }} className="num text-lg" />
        </Field>
        <div className="mt-4 flex gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3.5 text-xs text-fog">
          <Info className="size-4 shrink-0 text-mint" />
          Cuando un socio apruebe tu pedido, te enviamos los datos de la cuenta para transferir. El aporte impacta en tu saldo cuando confirmamos la recepción.
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              if (parsed < 500) {
                setErr('El aporte mínimo es de USD 500,00.')
                return
              }
              createRequest({ clientId: demoClientId, kind: 'deposito', amount: parsed, note: 'Aporte adicional al contrato' })
              toast({ title: 'Solicitud enviada', body: `Depósito de ${money(parsed)}.` })
              close()
            }}
          >
            Solicitar depósito
          </Button>
        </div>
      </Modal>

      <Modal open={open === 'modalidad'} onClose={close} origin={origin} title="Cambiar modalidad" description="El cambio rige desde el cierre siguiente a la aprobación.">
        <div className="grid gap-2 sm:grid-cols-2">
          {(['retirar', 'reinvertir'] as const).map((m) => (
            <div key={m} className={cn('rounded-xl border p-4', m === d.contract.modality ? 'border-white/10 opacity-60' : 'border-mint/50 bg-mint/8')}>
              <div className="font-semibold capitalize">{m}</div>
              <div className="mt-1 text-xs text-mist">{m === 'retirar' ? 'El rendimiento queda disponible para retirar.' : 'El rendimiento se suma al capital cada mes.'}</div>
              <div className="mt-2 text-[11px] font-semibold">{m === d.contract.modality ? 'Actual' : 'Nueva'}</div>
            </div>
          ))}
        </div>
        {pendingModality && <div className="mt-4 text-xs text-warn">Ya tenés un cambio de modalidad en curso.</div>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={close}>
            Cancelar
          </Button>
          <Button
            disabled={pendingModality}
            onClick={() => {
              createRequest({ clientId: demoClientId, kind: 'modalidad', modality: otherModality })
              toast({ title: 'Solicitud enviada', body: `Cambio a "${otherModality === 'retirar' ? 'Retirar' : 'Reinvertir'}".` })
              close()
            }}
          >
            Pasar a {otherModality === 'retirar' ? 'Retirar' : 'Reinvertir'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function ActionCard({ icon: Icon, title, text, onClick, highlight }: { icon: typeof Wallet; title: string; text: string; onClick: (e: React.MouseEvent) => void; highlight?: boolean }) {
  return (
    <button onClick={onClick} className="group text-left transition-transform active:scale-[0.98]">
      <Glass className={cn('flex h-full items-center gap-4 p-5 transition-colors group-hover:border-white/20', highlight && 'grad-border')}>
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-[image:var(--accent-grad)]">
          <Icon className="size-5" />
        </div>
        <div className="min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="num truncate text-xs text-mist">{text}</div>
        </div>
      </Glass>
    </button>
  )
}
