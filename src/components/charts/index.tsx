import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import { money, moneyShort, pct } from '@/lib/utils'

const AXIS = { fill: 'rgba(199,209,203,0.55)', fontSize: 11, fontFamily: 'Geist, Inter Tight, sans-serif' }

function GlassTip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; fmt: (v: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/[0.14] bg-[#141c17]/90 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-mist">{label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-sm">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span className="text-fog">{p.name}</span>
          <span className="num ml-auto pl-4 font-semibold text-white">{fmt(p.value)}</span>
        </div>
      ))}
    </div>
  )
}

const tipProps = (fmt: (v: number) => string) => ({
  content: <GlassTip fmt={fmt} />,
  cursor: { stroke: 'rgba(198,240,212,0.3)', strokeWidth: 1, strokeDasharray: '3 4', fill: 'rgba(255,255,255,0.025)' },
  animationDuration: 250,
  animationEasing: 'ease-out' as const,
})

export function AreaTrend({ data, dataKey, name, height = 240, id }: { data: Record<string, number | string>[]; dataKey: string; name: string; height?: number; id: string }) {
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fdcaa" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#8fdcaa" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8fdcaa" />
            <stop offset="100%" stopColor="#b4e9c7" />
          </linearGradient>
          <filter id={`${id}-glow`} x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" strokeDasharray="2 6" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} dy={6} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => moneyShort(v)} width={112} domain={['auto', 'auto']} />
        <Tooltip {...tipProps((v) => money(v))} />
        <Area
          type="linear"
          dataKey={dataKey}
          name={name}
          stroke={`url(#${id}-stroke)`}
          strokeWidth={1.8}
          fill={`url(#${id}-fill)`}
          filter={`url(#${id}-glow)`}
          isAnimationActive={!reduce}
          animationDuration={1300}
          animationEasing="ease-out"
          activeDot={{ r: 4.5, fill: '#c6f0d4', stroke: '#0c120f', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function BarsMonthly({ data, dataKey, name, height = 240, fmt = (v: number) => money(v), rateKey }: { data: Record<string, number | string>[]; dataKey: string; name: string; height?: number; fmt?: (v: number) => string; rateKey?: string }) {
  const reduce = useReducedMotion()
  const max = Math.max(...data.map((d) => Number(d[dataKey])))
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="bar-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b4e9c7" />
            <stop offset="100%" stopColor="#5fc48c" stopOpacity={0.85} />
          </linearGradient>
          <linearGradient id="bar-grad-dim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fdcaa" stopOpacity={0.75} />
            <stop offset="100%" stopColor="#3f8a62" stopOpacity={0.55} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" strokeDasharray="2 6" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} dy={6} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => (rateKey ? pct(v, 1) : moneyShort(v))} width={rateKey ? 44 : 86} />
        <Tooltip {...tipProps(fmt)} />
        <Bar dataKey={dataKey} name={name} radius={[8, 8, 8, 8]} isAnimationActive={!reduce} animationDuration={900} maxBarSize={22} background={{ fill: 'rgba(255,255,255,0.035)', radius: 8 } as never}>
          {data.map((d, i) => (
            <Cell key={i} fill={Number(d[dataKey]) === max ? 'url(#bar-grad)' : 'url(#bar-grad-dim)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Barras de a pares (como "entra y sale" de la referencia): menta y gris, cada una sobre un riel tenue.
 *  La leyenda va arriba con el total del período de cada serie y, opcional, un neto. */
export function DoubleBars({
  data,
  a,
  b,
  height = 240,
  stacked,
  net,
}: {
  data: Record<string, number | string>[]
  a: { key: string; name: string; color?: string }
  b: { key: string; name: string; color?: string }
  height?: number
  stacked?: boolean
  net?: { name: string; value: number }
}) {
  const reduce = useReducedMotion()
  const sum = (k: string) => data.reduce((s, d) => s + Number(d[k] || 0), 0)
  const last = data.length - 1
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-mist">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-mint" /> {a.name} <span className="num font-medium text-white">{moneyShort(sum(a.key))}</span>
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-[#8a948e]" /> {b.name} <span className="num font-medium text-white">{moneyShort(sum(b.key))}</span>
        </span>
        {net && (
          <span className="flex items-center gap-1.5">
            {net.name} <span className="num font-medium text-mint">{moneyShort(net.value)}</span>
          </span>
        )}
      </div>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barGap={4} barCategoryGap="22%">
          <defs>
            <linearGradient id="dbl-a" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a6e3bc" />
              <stop offset="100%" stopColor="#4fae78" stopOpacity={0.9} />
            </linearGradient>
            <linearGradient id="dbl-b" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9aa39e" stopOpacity={0.85} />
              <stop offset="100%" stopColor="#5d6762" stopOpacity={0.7} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.06)" strokeDasharray="2 6" />
          <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} dy={6} />
          <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => moneyShort(v)} width={112} />
          <Tooltip {...tipProps((v) => money(v))} />
          <Bar dataKey={a.key} name={a.name} fill="url(#dbl-a)" radius={stacked ? [0, 0, 6, 6] : [7, 7, 7, 7]} stackId={stacked ? 's' : undefined} isAnimationActive={!reduce} animationDuration={800} maxBarSize={20} background={stacked ? undefined : ({ fill: 'rgba(255,255,255,0.035)', radius: 7 } as never)}>
            {data.map((_, i) => (
              <Cell key={i} fillOpacity={i === last ? 1 : 0.88} stroke={i === last ? 'rgba(255,255,255,0.5)' : undefined} strokeWidth={i === last ? 1 : 0} />
            ))}
          </Bar>
          <Bar dataKey={b.key} name={b.name} fill="url(#dbl-b)" radius={[7, 7, 7, 7]} stackId={stacked ? 's' : undefined} isAnimationActive={!reduce} animationBegin={250} animationDuration={800} maxBarSize={20} background={stacked ? undefined : ({ fill: 'rgba(255,255,255,0.035)', radius: 7 } as never)} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
