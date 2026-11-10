import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { AlertTriangle, CalendarCheck2, FileSpreadsheet, Inbox, Landmark, LayoutDashboard, LifeBuoy, ScrollText, ShieldAlert, UserPlus, Users, Wallet } from 'lucide-react'
import { useDemo } from '@/store/store'
import { CURRENT_PARTNER } from '@/data/mockData'
import { AppLayout, PageTitle, type NavItem } from '@/components/shell/AppLayout'
import { AreaTrend, BarsMonthly, DoubleBars } from '@/components/charts'
import { Avatar, Badge, Glass, Item, KpiCard, Money, Progress, Segmented, Stagger } from '@/components/ui'
import { aumAt, balanceOf, commitments } from '@/lib/ledger'
import { addMonths, cn, fdate, money, moneyShort, monthShort } from '@/lib/utils'
import { ChartHead } from '@/views/client/ClientArea'
import { Requests } from './Requests'
import { Clients } from './Clients'
import { MonthlyClose } from './MonthlyClose'
import { Altas, Bitacora } from './AltasLog'

export type PSec = 'inicio' | 'solicitudes' | 'clientes' | 'cierre' | 'altas' | 'bitacora'

export function PartnerPanel() {
  const { data, today } = useDemo()
  const [sec, setSec] = useState<PSec>('inicio')
  const pendingReq = data.requests.filter((r) => r.status === 'pendiente' || r.status === 'aprobada').length
  const pendingAltas = data.altas.filter((a) => a.status === 'pendiente').length
  const items: NavItem<PSec>[] = [
    { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
    { id: 'solicitudes', label: 'Solicitudes', icon: Inbox, badge: pendingReq },
    { id: 'clientes', label: 'Clientes', icon: Users },
    { id: 'cierre', label: 'Cierre mensual', icon: FileSpreadsheet },
    { id: 'altas', label: 'Altas pendientes', icon: UserPlus, badge: pendingAltas },
    { id: 'bitacora', label: 'Bitácora', icon: ScrollText, divider: true },
  ]
  const fund = data.funds.retiros
  const com90 = commitments(data, today)[2]
  const cover = Math.round((fund / com90.total) * 100)
  return (
    <AppLayout
      items={items}
      active={sec}
      onChange={setSec}
      layoutKey="partner"
      subtitle="Panel de socios"
      search="Buscar clientes, contratos y solicitudes"
      primary={{ label: 'Cargar el cierre del mes', onClick: () => setSec('cierre') }}
      bell={{ label: 'Solicitudes pendientes', dot: pendingReq > 0, onClick: () => setSec('solicitudes') }}
      user={{ name: CURRENT_PARTNER.name }}
      highlight={
        <button onClick={() => setSec('inicio')} className={cn('glass block w-full p-4 text-left', cover < 100 && 'tint-alert')}>
          <div className="text-[12px] text-fog">Cobertura de retiros a 90 días</div>
          <div className={cn('num mt-1.5 font-display text-[26px] font-medium leading-none tracking-tight', cover < 100 && 'text-alert')}>{cover}%</div>
          <div className="num mt-2 text-[11px] text-mist">
            Fondo {moneyShort(fund)} contra {moneyShort(com90.total)} comprometidos
          </div>
        </button>
      }
      footer={
        <div className="flex items-center gap-3 px-1">
          <Avatar name={CURRENT_PARTNER.name} size={34} />
          <div className="hide-collapsed min-w-0 leading-tight">
            <div className="truncate text-sm font-medium">{CURRENT_PARTNER.name}</div>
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
  const [r1, setR1] = useState<Range>('12')
  const [r2, setR2] = useState<Range>('todo')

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

  const flowsR = cut(flows, r1)
  const aumR = cut(aumSeries, r2)
  const net = flowsR.reduce((t, x) => t + x.aportes - x.retiros, 0)

  return (
    <div className="flex flex-col gap-4">
      <PageTitle
        eyebrow={`Hoy, ${fdate(today)}`}
        title={`Buen día, ${CURRENT_PARTNER.name.split(' ')[0]}`}
        sub="Cuánto capital gestiona el grupo, qué entra y qué sale, y si los fondos alcanzan para lo que viene."
        right={
          !nextClosePublished ? (
            <button onClick={() => goto('cierre')} className="grad-border flex items-center gap-2 rounded-xl bg-white/[0.05] px-4 py-2.5 text-sm font-medium hover:bg-white/10">
              <CalendarCheck2 className="size-4 text-mint" /> Hoy es 29: cargá el cierre del mes
            </button>
          ) : (
            <Badge tone="good">Cierre del 29/11 publicado</Badge>
          )
        }
      />

      <AnimatePresence>
        {short90 && (
          <motion.div initial={{ opacity: 0, y: -30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: 0.3 }}>
            <div className="grad-border alert-border flex flex-wrap items-center gap-4 rounded-[18px] bg-alert/[0.08] p-4 sm:p-5">
              <motion.div animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 2.2 }} className="grid size-10 shrink-0 place-items-center rounded-xl bg-alert/20">
                <ShieldAlert className="size-5 text-alert" />
              </motion.div>
              <div className="min-w-0 flex-1">
                <div className="font-medium">El fondo para retiros no cubre los compromisos a 90 días</div>
                <div className="num text-sm text-fog">
                  Faltan <span className="font-semibold text-white">{money(com[2].total - fund)}</span>. Compromisos {money(com[2].total)} contra un fondo de {money(fund)}.
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Item>
          <KpiCard icon={Landmark} label="Fondo total" tone="accent" sub={`Capital bajo gestión de ${data.contracts.filter((c) => c.status === 'activo').length} contratos`} spark={aumSeries.map((x) => x.aum)}>
            <Money value={aum} className="whitespace-nowrap" />
          </KpiCard>
        </Item>
        <Item>
          <KpiCard
            icon={LifeBuoy}
            label="Fondo de emergencia"
            sub={`${Math.round((data.funds.emergencia / data.funds.emergenciaObjetivo) * 100)}% del objetivo de ${money(data.funds.emergenciaObjetivo, 'USD', 0)}`}
            footer={<Progress value={(data.funds.emergencia / data.funds.emergenciaObjetivo) * 100} className="h-1.5" />}
          >
            <Money value={data.funds.emergencia} className="whitespace-nowrap" />
          </KpiCard>
        </Item>
        <Item>
          <KpiCard icon={Wallet} label="Fondo para retiros" tone={short90 ? 'warm' : 'default'} sub="Reservado para retiros y vencimientos" spark={flows.map((x) => x.retiros)}>
            <Money value={fund} className={cn('whitespace-nowrap', short90 && 'text-warn')} />
          </KpiCard>
        </Item>
        <Item>
          <KpiCard icon={Inbox} label="Solicitudes pendientes" sub={`${approvedReq} aprobadas por realizar · ${pendingAltas} ${pendingAltas === 1 ? 'alta' : 'altas'} por revisar`} onClick={() => goto('solicitudes')}>
            <span className="num">{pendingReq}</span>
          </KpiCard>
        </Item>
      </Stagger>

      <div className="grid gap-4 lg:grid-cols-2">
        <Glass className="p-5 sm:p-6">
          <ChartHead title="Aportes y retiros" sub="Por mes, con devoluciones de capital" right={<Segmented layoutId="p-r1" value={r1} onChange={setR1} options={RANGES} />} />
          <DoubleBars data={flowsR} a={{ key: 'aportes', name: 'Aportes' }} b={{ key: 'retiros', name: 'Retiros' }} net={{ name: 'Neto', value: net }} height={280} />
        </Glass>
        <Glass className="p-5 sm:p-6">
          <ChartHead title="Capital bajo gestión" sub="Fondo total al cierre de cada mes" right={<Segmented layoutId="p-r2" value={r2} onChange={setR2} options={RANGES} />} />
          <AreaTrend data={aumR} dataKey="aum" name="Capital bajo gestión" id="aum" height={306} />
        </Glass>
      </div>

      <Glass className="p-5 sm:p-6">
        <ChartHead title="Cobertura de retiros" sub="Retiros aprobados, rendimiento disponible y capital que vence, contra el fondo para retiros." />
        <div className="grid gap-3 md:grid-cols-3">
          {com.map((c) => {
            const ok = fund >= c.total
            const ratio = Math.min(100, (fund / c.total) * 100)
            return (
              <div key={c.days} className={cn('rounded-[14px] border p-4', ok ? 'border-white/[0.08] bg-white/[0.025]' : 'border-alert/35 bg-alert/[0.06]')}>
                <div className="flex items-center justify-between">
                  <span className="text-[13px] text-fog">A {c.days} días</span>
                  {ok ? <Badge tone="good">Cubierto</Badge> : <Badge tone="alert"><AlertTriangle className="size-3" /> No alcanza</Badge>}
                </div>
                <div className="num mt-3 font-display text-2xl font-medium tracking-tight">{money(c.total)}</div>
                <div className="mt-3 flex flex-col gap-1 text-xs">
                  <Line l="Retiros aprobados" v={c.aprobados} />
                  <Line l="Rendimiento disponible" v={c.disponible} />
                  <Line l="Capital que vence" v={c.vencimientos} />
                </div>
                <div className="mt-4">
                  <Progress value={ratio} tone={ok ? 'good' : 'alert'} className="h-1.5" />
                  <div className="num mt-1.5 text-[11px] text-mist">El fondo cubre el {Math.round((fund / c.total) * 100)}%</div>
                </div>
              </div>
            )
          })}
        </div>
      </Glass>

      <Glass className="p-5 sm:p-6">
        <ChartHead title="Vencimientos próximos" sub="Capital que vence en los próximos 6 meses" />
        <BarsMonthly data={maturities} dataKey="capital" name="Capital que vence" height={240} />
      </Glass>
    </div>
  )
}

type Range = '6' | '12' | 'todo'
const RANGES: { value: Range; label: string }[] = [
  { value: '6', label: '6 meses' },
  { value: '12', label: '12 meses' },
  { value: 'todo', label: 'Todo' },
]
const cut = <T,>(arr: T[], r: Range) => (r === 'todo' ? arr : arr.slice(-Number(r)))

function Line({ l, v }: { l: string; v: number }) {
  return (
    <div className="flex justify-between gap-2 text-mist">
      <span>{l}</span>
      <span className="num text-fog">{money(v)}</span>
    </div>
  )
}

