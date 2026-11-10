import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import { money, moneyShort, pct } from '@/lib/utils'

const AXIS = { stroke: 'rgba(197,214,206,0.45)', fontSize: 11, fontFamily: 'Manrope' }

function GlassTip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; fmt: (v: number) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-white/15 bg-ink-850/90 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl">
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
  cursor: { stroke: 'rgba(167,243,208,0.35)', strokeWidth: 1, fill: 'rgba(255,255,255,0.03)' },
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
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.38} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
          </linearGradient>
          <linearGradient id={`${id}-stroke`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#6ee7b7" />
          </linearGradient>
          <filter id={`${id}-glow`} x="-10%" y="-50%" width="120%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => moneyShort(v)} width={96} domain={['auto', 'auto']} />
        <Tooltip {...tipProps((v) => money(v))} />
        <Area
          type="monotone"
          dataKey={dataKey}
          name={name}
          stroke={`url(#${id}-stroke)`}
          strokeWidth={2.5}
          fill={`url(#${id}-fill)`}
          filter={`url(#${id}-glow)`}
          isAnimationActive={!reduce}
          animationDuration={1300}
          animationEasing="ease-out"
          activeDot={{ r: 5, fill: '#34d399', stroke: '#fff', strokeWidth: 2 }}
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
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.7} />
          </linearGradient>
          <linearGradient id="bar-grad-dim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f7d6b" stopOpacity={0.85} />
            <stop offset="100%" stopColor="#2a4a3e" stopOpacity={0.5} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => (rateKey ? pct(v, 1) : moneyShort(v))} width={rateKey ? 44 : 92} />
        <Tooltip {...tipProps(fmt)} />
        <Bar dataKey={dataKey} name={name} radius={[6, 6, 2, 2]} isAnimationActive={!reduce} animationDuration={900} maxBarSize={34}>
          {data.map((d, i) => (
            <Cell key={i} fill={Number(d[dataKey]) === max ? 'url(#bar-grad)' : 'url(#bar-grad-dim)'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function DoubleBars({
  data,
  a,
  b,
  height = 240,
  stacked,
}: {
  data: Record<string, number | string>[]
  a: { key: string; name: string; color: string }
  b: { key: string; name: string; color: string }
  height?: number
  stacked?: boolean
}) {
  const reduce = useReducedMotion()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
        <CartesianGrid vertical={false} stroke="rgba(255,255,255,0.05)" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={(v) => moneyShort(v)} width={92} />
        <Tooltip {...tipProps((v) => money(v))} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#c5d6ce', paddingTop: 6 }} />
        <Bar dataKey={a.key} name={a.name} fill={a.color} radius={stacked ? [0, 0, 2, 2] : [5, 5, 2, 2]} stackId={stacked ? 's' : undefined} isAnimationActive={!reduce} animationDuration={800} maxBarSize={26} />
        <Bar dataKey={b.key} name={b.name} fill={b.color} radius={[5, 5, 2, 2]} stackId={stacked ? 's' : undefined} isAnimationActive={!reduce} animationBegin={250} animationDuration={800} maxBarSize={26} />
      </BarChart>
    </ResponsiveContainer>
  )
}
