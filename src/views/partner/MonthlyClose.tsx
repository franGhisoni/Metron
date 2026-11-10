import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, Send, Upload, Wrench, XCircle } from 'lucide-react'
import { useDemo } from '@/store/store'
import { NEXT_CLOSE } from '@/data/mockData'
import { aumAt, balanceOf } from '@/lib/ledger'
import { Badge, Button, Glass, Modal, Money, SectionHead } from '@/components/ui'
import { cn, fdate, money, pct, round2 } from '@/lib/utils'
import type { PSec } from './PartnerPanel'

interface Row {
  key: string
  clientName: string
  contractId: string | null
  contractNumber: string
  capital: number
  rate: number
  error?: 'inexistente' | 'rango'
  status: 'ok' | 'error' | 'corregida' | 'excluida'
}

const RATE_MAX = 5

export function MonthlyClose({ goto }: { goto: (s: PSec) => void }) {
  const { data, today, publishClose, nextClosePublished } = useDemo()
  const [phase, setPhase] = useState<'idle' | 'validando' | 'preview' | 'publicado'>(nextClosePublished ? 'publicado' : 'idle')
  const [rows, setRows] = useState<Row[]>([])
  const [checked, setChecked] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const [before, setBefore] = useState({ aum: 0, rend: 0 })

  const buildRows = (): Row[] => {
    const active = data.contracts.filter((c) => c.status === 'activo')
    const base: Row[] = active
      .map((k) => {
        const b = balanceOf(data.movements, k.id, NEXT_CLOSE.date)
        const name = data.clients.find((c) => c.id === k.clientId)!.name
        return { key: k.id, clientName: name, contractId: k.id, contractNumber: k.number, capital: b.capital, rate: NEXT_CLOSE.rate, status: 'ok' as const }
      })
      .filter((r) => r.capital > 0)
    // Errores de la planilla de ejemplo: un monto fuera de rango (coma corrida) y un cliente que no existe
    const idx = base.findIndex((r) => r.clientName === 'Camila Godoy')
    if (idx >= 0) base[idx] = { ...base[idx], rate: 14.8, error: 'rango', status: 'error' }
    base.splice(Math.min(6, base.length), 0, { key: 'x-099', clientName: 'Rodrigo Paz', contractId: null, contractNumber: 'MS-2026-0999', capital: 22000, rate: NEXT_CLOSE.rate, error: 'inexistente', status: 'error' })
    return base
  }

  const upload = () => {
    const r = buildRows()
    setRows(r)
    setChecked(0)
    setPhase('validando')
  }

  // barrido de validación fila por fila
  useEffect(() => {
    if (phase !== 'validando') return
    if (checked >= rows.length) {
      const t = setTimeout(() => setPhase('preview'), 250)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setChecked((c) => c + 1), 90)
    return () => clearTimeout(t)
  }, [phase, checked, rows.length])

  const included = rows.filter((r) => r.status === 'ok' || r.status === 'corregida')
  const errors = rows.filter((r) => r.status === 'error')
  const totals = useMemo(() => {
    const capital = included.reduce((s, r) => s + r.capital, 0)
    const rend = included.reduce((s, r) => s + round2((r.capital * r.rate) / 100), 0)
    return { capital, rend }
  }, [included])

  const doPublish = () => {
    setBefore({ aum: aumAt(data.movements, today), rend: 0 })
    publishClose(included.map((r) => ({ contractId: r.contractId!, rate: r.rate })))
    setConfirm(false)
    setPhase('publicado')
  }

  const aumNow = aumAt(data.movements, today)
  const lastClose = [...data.closes].sort((a, b) => b.date.localeCompare(a.date))[0]
  const publishedRend = data.movements.filter((m) => m.closeId === lastClose.id && m.type === 'rendimiento').reduce((s, m) => s + m.amount, 0)

  return (
    <div>
      <SectionHead
        title="Cierre mensual"
        desc={`Cierre del ${fdate(NEXT_CLOSE.date)}. Subí la planilla, revisá la vista previa y publicá: cada cliente ve su resultado y su reporte nuevo.`}
      />

      {phase === 'idle' && (
        <Glass className="grad-border flex flex-col items-center gap-5 p-10 text-center">
          <div className="grid size-16 place-items-center rounded-2xl bg-[image:var(--accent-grad)] on-mint shadow-[0_0_40px_-6px_rgba(143,220,170,.9)]">
            <FileSpreadsheet className="size-7" />
          </div>
          <div>
            <h3 className="text-2xl font-semibold">Subí la planilla del 29</h3>
            <p className="mt-1 max-w-md text-sm text-mist">Validamos cada fila antes de publicar: que el cliente exista, que tenga contrato activo y que el rendimiento esté dentro del rango esperado.</p>
          </div>
          <Button size="lg" onClick={upload}>
            <Upload className="size-4" /> Subir planilla del 29
          </Button>
          <div className="text-xs text-mist">Se carga el archivo de ejemplo cierre_2026_11_29.xlsx</div>
        </Glass>
      )}

      {(phase === 'validando' || phase === 'preview') && (
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Kpi l="Filas en la planilla" v={String(rows.length)} />
            <Kpi l="Con error" v={String(errors.length)} tone={errors.length ? 'alert' : 'good'} />
            <Kpi l="Capital incluido" v={money(totals.capital)} />
            <Kpi l="Rendimiento a publicar" v={money(totals.rend)} tone="good" />
          </div>

          <AnimatePresence>
            {phase === 'preview' && errors.length > 0 && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-3 rounded-xl border border-alert/30 bg-alert/8 p-4 text-sm">
                <AlertTriangle className="size-5 shrink-0 text-alert" />
                Hay {errors.length} {errors.length === 1 ? 'fila' : 'filas'} con error. Corregilas o excluilas para poder publicar.
              </motion.div>
            )}
          </AnimatePresence>

          <Glass className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-white/8 px-5 py-3 text-sm">
              <FileSpreadsheet className="size-4 text-mint" />
              <span className="font-semibold">cierre_2026_11_29.xlsx</span>
              {phase === 'validando' ? (
                <span className="ml-auto flex items-center gap-1.5 text-xs text-mist">
                  <Loader2 className="size-3.5 animate-spin" /> Validando {Math.min(checked, rows.length)} de {rows.length}
                </span>
              ) : (
                <Badge tone="good" className="ml-auto">
                  Validación completa
                </Badge>
              )}
            </div>
            <div className="scroll-thin overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-white/8 text-left text-[11px] uppercase tracking-wider text-mist">
                    <th className="px-5 py-3 font-semibold">Cliente</th>
                    <th className="px-3 py-3 font-semibold">Contrato</th>
                    <th className="px-3 py-3 text-right font-semibold">Capital</th>
                    <th className="px-3 py-3 text-right font-semibold">Tasa</th>
                    <th className="px-3 py-3 text-right font-semibold">Rendimiento</th>
                    <th className="px-5 py-3 text-right font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const done = i < checked
                    const sweeping = i === checked && phase === 'validando'
                    const isErr = done && r.status === 'error'
                    return (
                      <motion.tr
                        key={r.key}
                        className={cn('relative border-b border-white/5 last:border-0', r.status === 'excluida' && 'opacity-40')}
                        animate={isErr ? { backgroundColor: ['rgba(248,113,113,0.35)', 'rgba(248,113,113,0.08)'] } : sweeping ? { backgroundColor: 'rgba(143,220,170,0.12)' } : { backgroundColor: 'rgba(0,0,0,0)' }}
                        transition={{ duration: isErr ? 0.9 : 0.15 }}
                      >
                        <td className="px-5 py-2.5 font-semibold">{r.clientName}</td>
                        <td className="num px-3 py-2.5 text-mist">{r.contractNumber}</td>
                        <td className="num px-3 py-2.5 text-right">{money(r.capital)}</td>
                        <td className={cn('num px-3 py-2.5 text-right', r.error === 'rango' && r.status === 'error' && 'font-semibold text-alert')}>{pct(r.rate)}</td>
                        <td className={cn('num px-3 py-2.5 text-right', r.status === 'excluida' && 'line-through')}>{money(round2((r.capital * r.rate) / 100))}</td>
                        <td className="px-5 py-2.5 text-right">
                          {!done ? (
                            <span className="text-xs text-mist">{sweeping ? 'Validando' : 'En espera'}</span>
                          ) : r.status === 'ok' ? (
                            <CheckCircle2 className="ml-auto size-4 text-good" />
                          ) : r.status === 'corregida' ? (
                            <Badge tone="mint">Corregida</Badge>
                          ) : r.status === 'excluida' ? (
                            <Badge>Excluida</Badge>
                          ) : (
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <span className="flex items-center gap-1 text-xs text-alert">
                                <XCircle className="size-3.5" />
                                {r.error === 'inexistente' ? 'Cliente inexistente' : `Fuera de rango (máx. ${RATE_MAX}%)`}
                              </span>
                              {phase === 'preview' && r.error === 'rango' && (
                                <Button size="sm" variant="outline" onClick={() => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, rate: NEXT_CLOSE.rate, status: 'corregida' } : x)))}>
                                  <Wrench className="size-3" /> Corregir a {pct(NEXT_CLOSE.rate)}
                                </Button>
                              )}
                              {phase === 'preview' && (
                                <Button size="sm" variant="ghost" onClick={() => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, status: 'excluida' } : x)))}>
                                  Excluir
                                </Button>
                              )}
                            </div>
                          )}
                        </td>
                      </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Glass>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button variant="ghost" onClick={() => setPhase('idle')}>
              Descartar planilla
            </Button>
            <Button size="lg" glowBorder={phase === 'preview' && errors.length === 0} disabled={phase !== 'preview' || errors.length > 0} onClick={() => setConfirm(true)}>
              <Send className="size-4" /> Publicar cierre
            </Button>
          </div>
        </div>
      )}

      {phase === 'publicado' && (
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col gap-3">
          <Glass className="grad-border flex flex-col items-center gap-4 p-10 text-center">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }} className="grid size-16 place-items-center rounded-full bg-good/15">
              <CheckCircle2 className="size-8 text-good" />
            </motion.div>
            <h3 className="text-2xl font-semibold">Cierre del {fdate(NEXT_CLOSE.date)} publicado</h3>
            <p className="max-w-md text-sm text-mist">Cada cliente ya ve su rendimiento del mes y su nuevo reporte mensual. Los contratos en modalidad reinvertir sumaron el rendimiento al capital.</p>
            <div className="mt-2 grid w-full max-w-xl gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs text-mist">Fondo total</div>
                <Money value={aumNow} from={before.aum || aumNow - publishedRend} duration={1.6} className="font-display text-2xl font-bold" />
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <div className="text-xs text-mist">Rendimiento publicado</div>
                <Money value={publishedRend} duration={1.6} className="font-display text-2xl font-bold text-good" />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={() => goto('inicio')}>
                Ver el panel
              </Button>
              <Button variant="secondary" onClick={() => goto('bitacora')}>
                Ver la bitácora
              </Button>
            </div>
          </Glass>
        </motion.div>
      )}

      <Modal open={confirm} onClose={() => setConfirm(false)} title="Publicar el cierre" description="Esta acción publica el resultado en la cuenta de cada cliente y genera el reporte mensual.">
        <div className="flex flex-col gap-2 text-sm">
          <Line l="Fecha de cierre" v={fdate(NEXT_CLOSE.date)} />
          <Line l="Clientes incluidos" v={String(included.length)} />
          <Line l="Filas excluidas" v={String(rows.filter((r) => r.status === 'excluida').length)} />
          <Line l="Rendimiento total" v={money(totals.rend)} />
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirm(false)}>
            Volver
          </Button>
          <Button onClick={doPublish}>Confirmar y publicar</Button>
        </div>
      </Modal>
    </div>
  )
}

function Kpi({ l, v, tone }: { l: string; v: string; tone?: 'alert' | 'good' }) {
  return (
    <Glass className="p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-mist">{l}</div>
      <div className={cn('num mt-1 font-display text-xl font-bold', tone === 'alert' && 'text-alert', tone === 'good' && 'text-good')}>{v}</div>
    </Glass>
  )
}
function Line({ l, v }: { l: string; v: string }) {
  return (
    <div className="flex justify-between border-b border-white/8 pb-2">
      <span className="text-mist">{l}</span>
      <span className="num font-semibold">{v}</span>
    </div>
  )
}

