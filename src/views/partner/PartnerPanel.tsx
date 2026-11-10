import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarCheck2, FileSpreadsheet, Inbox, LayoutDashboard, ScrollText, ShieldAlert, UserPlus, Users } from 'lucide-react'
import { useDemo } from '@/store/store'
import { CURRENT_PARTNER } from '@/data/mockData'
import { AppLayout, type NavItem } from '@/components/shell/AppLayout'
import { AreaTrend, BarsMonthly, DoubleBars } from '@/components/charts'
import { Avatar, Badge, Glass, Item, Money, Progress, Stagger } from '@/components/ui'
import { aumAt, balanceOf, commitments } from '@/lib/ledger'
import { addMonths, cn, fdate, money, monthShort } from '@/lib/utils'
import { ChartHead } from '@/views/client/ClientArea'
import { Requests } from './Requests'
import { Clients } from './Clients'
import { MonthlyClose } from './MonthlyClose'
import { Altas, Bitacora } from './AltasLog'

export type PSec = 'inicio' | 'solicitudes' | 'clientes' | 'cierre' | 'altas' | 'bitacora'

export function PartnerPanel() {
  const { data } = useDemo()
  const [sec, setSec] = useState<PSec>('inicio')
  const pendingReq = data.requests.filter((r) => r.status === 'pendiente' || r.status === 'aprobada').length
  const pendingAltas = data.altas.filter((a) => a.status === 'pendiente').length
  const items: NavItem<PSec>[] = [
    { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
    { id: 'solicitudes', label: 'Solicitudes', icon: Inbox, badge: pendingReq },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'cierre', label: 'Cierre mensual', icon: FileSpreadsheet },
    { id: 'altas', label: 'Altas pendientes', icon: UserPlus, badge: pendingAltas },
    { id: 'bitacora', label: 'Bitácora', icon: ScrollText },
  ]
  return (
    <AppLayout
      items={items}
      active={sec}
      onChange={setSec}
      layoutKey="partner"
      subtitle="Panel de socios"
      footer={
        <div className="flex items-center gap-3 rounded-xl border border-white/8 p-3">
          <Avatar name={CURRENT_PARTNER.name} size={34} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">{CURRENT_PARTNER.name}</div>
            <div className="truncate text-[11px] text-mist">{CURRENT_PARTNER.role}</div>
          </div>
        </div>
      }
    >
      {sec === 'inicio' && <Home goto={setSec} />}
      {sec === 'solicitudes' && <Requests />}
      {sec === 'clientes' && <Clients />}
      {sec === 'cierre' && <MonthlyClose goto={setSec} />}
      {sec === 'altas' && <Altas />}
      {sec === 'bitacora' && <Bitacora />}
    </AppLayout>
  )
}

function Home({ goto }: { goto: (s: PSec) => void }) {
  const { data, today, nextClosePublished } = useDemo()
  const aum = aumAt(data.movements, today)
  const com = useMemo(() => commitments(data, today), [data, today])
  const fund = data.funds.retiros
  const short90 = com[2].total > fund
  const pendingReq = data.requests.filter((r) => r.status === 'pendiente').length
  const approvedReq = data.requests.filter((r) => r.status === 'aprobada').length
  const pendingAltas = data.altas.filter((a) => a.status === 'pendiente').length

  const aumSeries = useMemo(() => {
    const closes = [...data.closes].sort((a, b) => a.date.localeCompare(b.date)).slice(-14)
    return closes.map((c) => ({ label: monthShort(c.date), aum: aumAt(data.movements, c.date) }))
  }, [data])

  const flows = useMemo(() => {
    const months: string[] = []
    for (let i = 11; i >= 0; i--) months.push(addMonths(`${today.slice(0, 7)}-01`, -i).slice(0, 7))
    return months.map((ym) => {
      let aportes = 0
      let retiros = 0
      for (const m of data.movements) {
        if (!m.date.startsWith(ym)) continue
        if (m.type === 'deposito' || m.type === 'aporte') aportes += m.amount
        if (m.type === 'retiro') retiros += -m.amount
      }
      return { label: monthShort(`${ym}-01`), aportes: Math.round(aportes), retiros: Math.round(retiros) }
    })
  }, [data, today])

  const maturities = useMemo(() => {
    const res = []
    for (let i = 1; i <= 6; i++) {
      const ym = addMonths(`${today.slice(0, 7)}-01`, i).slice(0, 7)
      let total = 0
      for (const c of data.contracts) if (c.status === 'activo' && c.maturity.startsWith(ym)) total += balanceOf(data.movements, c.id).capital
      res.push({ label: monthShort(`${ym}-01`), capital: Math.round(total) })
    }
    return res
  }, [data, today])

  return (
    <div className="flex flex-col gap-3">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="num text-sm text-mist">Hoy, {fdate(today)}</div>
          <h1 className="text-3xl font-bold sm:text-4xl">Buen día, {CURRENT_PARTNER.name.split(' ')[0]}</h1>
        </div>
        {!nextClosePublished ? (
          <button onClick={() => goto('cierre')} className="grad-border flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2.5 text-sm font-semibold hover:bg-white/10">
            <CalendarCheck2 className="size-4 text-mint" /> Hoy es 29: cargá el cierre del mes
          </button>
        ) : (
          <Badge tone="good">Cierre del 29/11 publicado</Badge>
        )}
      </div>

      <AnimatePresence>
        {short90 && (
          <motion.div initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.3 }}>
            <div className="grad-border alert-border flex flex-wrap items-center gap-4 rounded-2xl bg-alert/10 p-4 sm:p-5">
              <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 2.2 }} className="grid size-10 shrink-0 place-items-center rounded-xl bg-alert/20">
                <ShieldAlert className="size-5 text-alert" />
              </motion.div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">El fondo para retiros no cubre los compromisos a 90 días</div>
                <div className="num text-sm text-fog">
                  Faltan <span className="font-semibold text-white">{money(com[2].total - fund)}</span>. Compromisos {money(com[2].total)} contra un fondo de {money(fund)}.
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Item>
          <Glass className="grad-border flex h-full flex-col gap-3 p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">Fondo total</span>
            <Money value={aum} className="whitespace-nowrap font-display text-[clamp(1.35rem,2vw,1.9rem)] font-bold" />
            <span className="text-xs text-mist">Capital bajo gestión de {data.contracts.filter((c) => c.status === 'activo').length} contratos</span>
          </Glass>
        </Item>
        <Item>
          <Glass className="flex h-full flex-col gap-3 p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">Fondo de emergencia</span>
            <Money value={data.funds.emergencia} className="whitespace-nowrap font-display text-[clamp(1.35rem,2vw,1.9rem)] font-bold" />
            <Progress value={(data.funds.emergencia / data.funds.emergenciaObjetivo) * 100} />
            <span className="num text-xs text-mist">
              {Math.round((data.funds.emergencia / data.funds.emergenciaObjetivo) * 100)}% del objetivo de {money(data.funds.emergenciaObjetivo, 'USD', 0)}
            </span>
          </Glass>
        </Item>
        <Item>
          <Glass className="flex h-full flex-col gap-3 p-5">
            <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">Fondo para retiros</span>
            <Money value={fund} className={cn("whitespace-nowrap font-display text-[clamp(1.35rem,2vw,1.9rem)] font-bold", short90 && "text-warn")} />
            <span className="text-xs text-mist">Reservado para retiros y vencimientos</span>
          </Glass>
        </Item>
        <Item>
          <button onClick={() => goto('solicitudes')} className="h-full w-full text-left">
            <Glass className="flex h-full flex-col gap-3 p-5 transition-colors hover:border-white/20">
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-mist">Solicitudes pendientes</span>
              <span className="num font-display text-3xl font-bold">{pendingReq}</span>
              <span className="text-xs text-mist">
                {approvedReq} aprobadas por realizar · {pendingAltas} {pendingAltas === 1 ? 'alta' : 'altas'} por revisar
              </span>
            </Glass>
          </button>
        </Item>
      </Stagger>

      <Glass className="p-5 sm:p-6">
        <ChartHead title="Cobertura de retiros" sub="Retiros aprobados, rendimiento disponible y capital que vence, contra el fondo para retiros." />
        <div className="grid gap-3 md:grid-cols-3">
          {com.map((c) => {
            const ok = fund >= c.total
            const ratio = Math.min(100, (fund / c.total) * 100)
            return (
              <div key={c.days} className={cn('rounded-xl border p-4', ok ? 'border-white/10 bg-white/[0.03]' : 'border-alert/40 bg-alert/[0.07]')}>
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-semibold">A {c.days} días</span>
                  {ok ? <Badge tone="good">Cubierto</Badge> : <Badge tone="alert"><AlertTriangle className="size-3" /> No alcanza</Badge>}
                </div>
                <div className="num mt-3 font-display text-2xl font-bold">{money(c.total)}</div>
                <div className="mt-3 flex flex-col gap-1 text-xs">
                  <Line l="Retiros aprobados" v={c.aprobados} />
                  <Line l="Rendimiento disponible" v={c.disponible} />
                  <Line l="Capital que vence" v={c.vencimientos} />
                </div>
                <div className="mt-4">
                  <Progress value={ratio} tone={ok ? 'good' : 'alert'} />
                  <div className="num mt-1.5 text-[11px] text-mist">El fondo cubre el {Math.round((fund / c.total) * 100)}%</div>
                </div>
              </div>
            )
          })}
        </div>
      </Glass>

      <Glass className="p-5">
        <ChartHead title="Capital bajo gestión" sub="Últimos 14 cierres" />
        <AreaTrend data={aumSeries} dataKey="aum" name="Capital bajo gestión" id="aum" height={260} />
      </Glass>
      <div className="grid gap-3 lg:grid-cols-5">
        <Glass className="p-5 lg:col-span-3">
          <ChartHead title="Aportes contra retiros" sub="Por mes, últimos 12 meses. Incluye devoluciones de capital al vencimiento." />
          <DoubleBars data={flows} a={{ key: 'aportes', name: 'Aportes', color: '#10b981' }} b={{ key: 'retiros', name: 'Retiros', color: '#9fb8ad' }} height={250} />
        </Glass>
        <Glass className="p-5 lg:col-span-2">
          <ChartHead title="Vencimientos próximos" sub="Capital que vence en los próximos 6 meses" />
          <BarsMonthly data={maturities} dataKey="capital" name="Capital que vence" height={250} />
        </Glass>
      </div>
    </div>
  )
}

function Line({ l, v }: { l: string; v: number }) {
  return (
    <div className="flex justify-between gap-2 text-mist">
      <span>{l}</span>
      <span className="num text-fog">{money(v)}</span>
    </div>
  )
}

