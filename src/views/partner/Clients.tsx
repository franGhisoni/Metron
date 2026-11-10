import { useMemo, useState } from 'react'
import { ArrowDownUp, Search } from 'lucide-react'
import { useDemo } from '@/store/store'
import { balanceOf, progressOf } from '@/lib/ledger'
import { Avatar, Badge, Drawer, Field, Glass, Input, Progress, SectionHead, Select } from '@/components/ui'
import { addDays, cn, fdate, money } from '@/lib/utils'
import { MovementsTable } from '@/views/client/ClientArea'

type Sort = 'capital' | 'rendimiento' | 'vencimiento' | 'nombre'

export function Clients() {
  const { data, today } = useDemo()
  const [q, setQ] = useState('')
  const [mod, setMod] = useState<'todas' | 'retirar' | 'reinvertir'>('todas')
  const [venc, setVenc] = useState<'todos' | '30' | '90' | '180'>('todos')
  const [cap, setCap] = useState<'todos' | 'chico' | 'medio' | 'grande'>('todos')
  const [sort, setSort] = useState<Sort>('capital')
  const [open, setOpen] = useState<string | null>(null)

  const rows = useMemo(() => {
    return data.clients
      .map((cl) => {
        const k = data.contracts.find((c) => c.clientId === cl.id && c.status === 'activo')!
        const b = balanceOf(data.movements, k.id)
        return { cl, k, b }
      })
      .filter(({ cl, k, b }) => {
        if (q && !`${cl.name} ${cl.doc} ${k.number}`.toLowerCase().includes(q.toLowerCase())) return false
        if (mod !== 'todas' && k.modality !== mod) return false
        if (venc !== 'todos' && k.maturity > addDays(today, Number(venc))) return false
        if (cap === 'chico' && b.capital >= 25000) return false
        if (cap === 'medio' && (b.capital < 25000 || b.capital >= 80000)) return false
        if (cap === 'grande' && b.capital < 80000) return false
        return true
      })
      .sort((a, b) => {
        if (sort === 'capital') return b.b.capital - a.b.capital
        if (sort === 'rendimiento') return b.b.rendAcum - a.b.rendAcum
        if (sort === 'vencimiento') return a.k.maturity.localeCompare(b.k.maturity)
        return a.cl.name.localeCompare(b.cl.name)
      })
  }, [data, q, mod, venc, cap, sort, today])

  return (
    <div>
      <SectionHead title="Clientes" desc={`${data.clients.length} clientes con contrato activo. Tocá una fila para ver la ficha.`} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Field label="Buscar" className="xl:col-span-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mist" />
            <Input id="cli-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, CUIT o contrato" className="pl-9" />
          </div>
        </Field>
        <Field label="Capital">
          <Select id="cli-cap" value={cap} onChange={(e) => setCap(e.target.value as typeof cap)}>
            <option value="todos">Todos</option>
            <option value="chico">Hasta USD 25.000</option>
            <option value="medio">USD 25.000 a 80.000</option>
            <option value="grande">Más de USD 80.000</option>
          </Select>
        </Field>
        <Field label="Modalidad">
          <Select id="cli-mod" value={mod} onChange={(e) => setMod(e.target.value as typeof mod)}>
            <option value="todas">Todas</option>
            <option value="retirar">Retirar</option>
            <option value="reinvertir">Reinvertir</option>
          </Select>
        </Field>
        <Field label="Vencimiento">
          <Select id="cli-venc" value={venc} onChange={(e) => setVenc(e.target.value as typeof venc)}>
            <option value="todos">Todos</option>
            <option value="30">Próximos 30 días</option>
            <option value="90">Próximos 90 días</option>
            <option value="180">Próximos 6 meses</option>
          </Select>
        </Field>
      </div>
      <Glass className="overflow-hidden">
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-white/8 text-left text-[11px] uppercase tracking-wider text-mist">
                <Th onClick={() => setSort('nombre')} active={sort === 'nombre'} className="px-5">Cliente</Th>
                <Th onClick={() => setSort('capital')} active={sort === 'capital'} right>Capital</Th>
                <Th onClick={() => setSort('rendimiento')} active={sort === 'rendimiento'} right>Rend. acumulado</Th>
                <th className="px-3 py-3 text-right font-semibold">Disponible</th>
                <th className="px-3 py-3 font-semibold">Modalidad</th>
                <Th onClick={() => setSort('vencimiento')} active={sort === 'vencimiento'} className="pr-5">Vencimiento</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ cl, k, b }) => {
                const days = progressOf(k, today).daysLeft
                return (
                  <tr key={cl.id} onClick={() => setOpen(cl.id)} className="cursor-pointer border-b border-white/5 transition-colors last:border-0 hover:bg-white/[0.04]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={cl.name} size={32} />
                        <div>
                          <div className="font-semibold">{cl.name}</div>
                          <div className="num text-[11px] text-mist">{k.number}</div>
                        </div>
                      </div>
                    </td>
                    <td className="num px-3 py-3 text-right font-semibold">{money(b.capital)}</td>
                    <td className="num px-3 py-3 text-right text-good">{money(b.rendAcum)}</td>
                    <td className="num px-3 py-3 text-right text-fog">{money(b.disponible)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={k.modality === 'retirar' ? 'mint' : 'brand'}>{k.modality === 'retirar' ? 'Retirar' : 'Reinvertir'}</Badge>
                    </td>
                    <td className="num pr-5 py-3">
                      <div className="flex items-center gap-2">
                        {fdate(k.maturity)}
                        {days <= 30 && <Badge tone="warn">{days} días</Badge>}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-mist">
                    Ningún cliente coincide con los filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Glass>
      <ClientSheet id={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function Th({ children, onClick, active, right, className }: { children: string; onClick: () => void; active: boolean; right?: boolean; className?: string }) {
  return (
    <th className={cn('px-3 py-3 font-semibold', right && 'text-right', className)}>
      <button onClick={onClick} className={cn('inline-flex items-center gap-1 uppercase tracking-wider hover:text-white', active && 'text-mint-soft')}>
        {children}
        <ArrowDownUp className="size-3" />
      </button>
    </th>
  )
}

function ClientSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, today } = useDemo()
  const cl = data.clients.find((c) => c.id === id)
  const contracts = data.contracts.filter((c) => c.clientId === id).sort((a, b) => b.start.localeCompare(a.start))
  const reqs = data.requests.filter((r) => r.clientId === id)
  return (
    <Drawer open={!!cl} onClose={onClose} title={cl?.name ?? ''}>
      {cl && (
        <div className="flex flex-col gap-5">
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <Info l="DNI o CUIT" v={cl.doc} />
            <Info l="Cliente desde" v={fdate(cl.since)} />
            <Info l="Correo" v={cl.email} />
            <Info l="Teléfono" v={cl.phone} />
          </div>
          <h4 className="text-lg font-semibold">Contratos</h4>
          {contracts.map((k) => {
            const b = balanceOf(data.movements, k.id)
            const p = progressOf(k, today)
            return (
              <Glass key={k.id} className={cn('p-5', k.status === 'activo' && 'grad-border')}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="num font-semibold">{k.number}</div>
                  <Badge tone={k.status === 'activo' ? 'good' : 'neutral'}>{k.status === 'activo' ? 'Activo' : 'Finalizado'}</Badge>
                </div>
                <div className="num mt-1 text-xs text-mist">
                  {fdate(k.start)} al {fdate(k.maturity)} · {k.months} meses · {k.modality === 'retirar' ? 'Retirar' : 'Reinvertir'}
                </div>
                {k.status === 'activo' ? (
                  <>
                    <div className="mt-4 grid grid-cols-3 gap-3">
                      <Mini l="Capital" v={money(b.capital)} />
                      <Mini l="Rend. acumulado" v={money(b.rendAcum)} />
                      <Mini l="Disponible" v={money(b.disponible)} />
                    </div>
                    <div className="mt-4">
                      <Progress value={p.pct} />
                      <div className="num mt-1.5 text-[11px] text-mist">
                        {Math.round(p.pct)}% del plazo · faltan {p.daysLeft} días
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="num mt-3 text-sm text-fog">
                    Capital devuelto al vencimiento. Rendimiento total del contrato: {money(b.rendAcum)}.
                  </div>
                )}
              </Glass>
            )
          })}
          {reqs.some((r) => r.status === 'pendiente' || r.status === 'aprobada') && (
            <div className="rounded-xl border border-warn/30 bg-warn/8 p-4 text-sm text-fog">Tiene {reqs.filter((r) => r.status === 'pendiente' || r.status === 'aprobada').length} solicitudes en curso en la bandeja.</div>
          )}
          <h4 className="text-lg font-semibold">Movimientos del contrato activo</h4>
          <MovementsTable compact rows={data.movements.filter((m) => m.clientId === id && contracts[0] && m.contractId === contracts[0].id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))} />
        </div>
      )}
    </Drawer>
  )
}

function Info({ l, v }: { l: string; v: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5">
      <div className="text-[11px] uppercase tracking-wider text-mist">{l}</div>
      <div className="num truncate font-semibold">{v}</div>
    </div>
  )
}
function Mini({ l, v }: { l: string; v: string }) {
  return (
    <div>
      <div className="text-[11px] text-mist">{l}</div>
      <div className="num text-sm font-semibold">{v}</div>
    </div>
  )
}
