import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Check, CheckCheck, FileUp, Paperclip, X } from 'lucide-react'
import { useDemo } from '@/store/store'
import { balanceOf } from '@/lib/ledger'
import type { ClientRequest } from '@/lib/types'
import { Avatar, Badge, Button, Field, Glass, Input, Modal, Money, SectionHead, Segmented, StatusBadge, useToast } from '@/components/ui'
import { cn, fdate, money } from '@/lib/utils'

type Tab = 'pendiente' | 'aprobada' | 'historial'

export function requestTitle(r: ClientRequest) {
  if (r.kind === 'retiro') return 'Retiro de rendimiento'
  if (r.kind === 'deposito') return r.note?.includes('inicial') ? 'Depósito inicial' : 'Depósito'
  return `Cambio de modalidad a ${r.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'}`
}

export function Requests() {
  const { data, approveRequest, rejectRequest, completeRequest } = useDemo()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>('pendiente')
  const [rejecting, setRejecting] = useState<ClientRequest | null>(null)
  const [reason, setReason] = useState('')
  const [completing, setCompleting] = useState<ClientRequest | null>(null)
  const [file, setFile] = useState<string | null>(null)
  const [impact, setImpact] = useState<{ key: number; who: string; label: string; from: number; to: number } | null>(null)
  const name = (id: string) => data.clients.find((c) => c.id === id)?.name ?? id

  const list = data.requests
    .filter((r) => (tab === 'historial' ? r.status === 'realizada' || r.status === 'rechazada' : r.status === tab))
    .sort((a, b) => (tab === 'historial' ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt)))
  const count = (s: ClientRequest['status']) => data.requests.filter((r) => r.status === s).length

  const finish = () => {
    if (!completing || !file) return
    const r = completing
    const before = balanceOf(data.movements, r.contractId)
    completeRequest(r.id, file)
    if (r.kind === 'retiro') setImpact({ key: Date.now(), who: name(r.clientId), label: 'Disponible para retirar', from: before.disponible, to: before.disponible - (r.amount ?? 0) })
    else if (r.kind === 'deposito') setImpact({ key: Date.now(), who: name(r.clientId), label: 'Capital invertido', from: before.capital, to: before.capital + (r.amount ?? 0) })
    let body = ''
    if (r.kind === 'retiro') body = `El disponible de ${name(r.clientId)} pasa de ${money(before.disponible)} a ${money(before.disponible - (r.amount ?? 0))}.`
    else if (r.kind === 'deposito') body = `El capital de ${name(r.clientId)} pasa de ${money(before.capital)} a ${money(before.capital + (r.amount ?? 0))}.`
    else body = `${name(r.clientId)} pasa a la modalidad "${r.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'}".`
    toast({ title: 'Solicitud realizada', body })
    setCompleting(null)
    setFile(null)
  }

  return (
    <div>
      <SectionHead
        title="Bandeja de solicitudes"
        desc="Aprobá o rechazá cada pedido. Una vez hecha la transferencia, marcala como realizada con el comprobante: recién ahí impacta en el saldo del cliente."
      />
      <Segmented
        variant="tabs"
        layoutId="req-tabs"
        value={tab}
        onChange={setTab}
        className="mb-5"
        options={[
          { value: 'pendiente', label: `Pendientes (${count('pendiente')})` },
          { value: 'aprobada', label: `Por realizar (${count('aprobada')})` },
          { value: 'historial', label: 'Historial' },
        ]}
      />
      <AnimatePresence>
        {impact && (
          <motion.div key={impact.key} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <Glass className="grad-border mb-4 flex flex-wrap items-center gap-4 p-4">
              <CheckCheck className="size-5 text-good" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-semibold">Saldo de {impact.who} actualizado</div>
                <div className="text-xs text-mist">{impact.label}</div>
              </div>
              <span className="num text-sm text-mist line-through">{money(impact.from)}</span>
              <Money key={impact.key} value={impact.to} from={impact.from} duration={1.6} className="font-display text-xl font-bold text-mint-soft" />
              <button onClick={() => setImpact(null)} className="rounded-lg p-1 text-mist hover:text-white" aria-label="Cerrar"><X className="size-4" /></button>
            </Glass>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex flex-col gap-2">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((r) => {
            const b = balanceOf(data.movements, r.contractId)
            return (
              <motion.div
                key={r.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 120, scale: 0.96, transition: { duration: 0.35 } }}
              >
                <Glass className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
                  <Avatar name={name(r.clientId)} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{name(r.clientId)}</span>
                      <span className="text-sm text-fog">· {requestTitle(r)}</span>
                    </div>
                    <div className="num mt-0.5 text-xs text-mist">
                      Pedida el {fdate(r.createdAt)} {r.createdAt.slice(11, 16)}
                      {r.approvedBy && ` · aprobada por ${r.approvedBy}`}
                      {r.receipt && ` · ${r.receipt}`}
                      {r.kind === 'retiro' && r.status !== 'realizada' && r.status !== 'rechazada' && ` · disponible del cliente ${money(b.disponible)}`}
                    </div>
                    {r.reason && <div className="mt-1 text-xs text-alert/90">Motivo: {r.reason}</div>}
                  </div>
                  {r.amount != null && <div className="num font-display text-lg font-semibold">{money(r.amount)}</div>}
                  {r.status === 'pendiente' && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="danger" onClick={() => { setReason(''); setRejecting(r) }}>
                        <X className="size-3.5" /> Rechazar
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          approveRequest(r.id)
                          toast({ title: 'Solicitud aprobada', body: `Pasó a "Por realizar". Cuando hagas la transferencia, marcala como realizada.` })
                        }}
                      >
                        <Check className="size-3.5" /> Aprobar
                      </Button>
                    </div>
                  )}
                  {r.status === 'aprobada' && (
                    <Button size="sm" glowBorder onClick={() => { setFile(null); setCompleting(r) }}>
                      <CheckCheck className="size-3.5" /> Marcar como realizada
                    </Button>
                  )}
                  {(r.status === 'realizada' || r.status === 'rechazada') && <StatusBadge status={r.status} />}
                </Glass>
              </motion.div>
            )
          })}
        </AnimatePresence>
        {list.length === 0 && (
          <Glass className="p-10 text-center text-mist">{tab === 'pendiente' ? 'No hay solicitudes pendientes. Todo al día.' : tab === 'aprobada' ? 'No hay solicitudes aprobadas por realizar.' : 'Sin historial.'}</Glass>
        )}
      </div>

      <Modal open={!!rejecting} onClose={() => setRejecting(null)} title="Rechazar solicitud" description={rejecting ? `${name(rejecting.clientId)} · ${requestTitle(rejecting)}` : ''}>
        <Field label="Motivo" hint="El cliente lo ve en su portal.">
          <Input id="rej-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Por ejemplo: la cuenta de destino no está a nombre del titular" />
        </Field>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRejecting(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 4}
            onClick={() => {
              rejectRequest(rejecting!.id, reason.trim())
              toast({ title: 'Solicitud rechazada', body: 'Le avisamos al cliente con el motivo.' })
              setRejecting(null)
            }}
          >
            Rechazar
          </Button>
        </div>
      </Modal>

      <Modal open={!!completing} onClose={() => setCompleting(null)} title="Marcar como realizada" description="Adjuntá el comprobante de la transferencia. Al confirmar, se registra el movimiento en la cuenta del cliente.">
        {completing && (
          <>
            <div className="mb-4 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm">
              <span className="text-fog">
                {name(completing.clientId)} · {requestTitle(completing)}
              </span>
              {completing.amount != null && <span className="num font-semibold">{money(completing.amount)}</span>}
            </div>
            <button
              onClick={() => setFile(`comprobante-transferencia-${completing.id}.pdf`)}
              className={cn('flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-sm transition', file ? 'border-good/50 bg-good/5' : 'border-white/15 hover:border-mint/50 hover:bg-mint/5')}
            >
              {file ? (
                <>
                  <Paperclip className="size-5 text-good" />
                  <span className="font-semibold">{file}</span>
                  <Badge tone="good">Comprobante adjunto</Badge>
                </>
              ) : (
                <>
                  <FileUp className="size-6 text-mint" />
                  <span className="font-semibold">Adjuntar comprobante</span>
                  <span className="text-xs text-mist">PDF o imagen. En la demo se simula un archivo de ejemplo.</span>
                </>
              )}
            </button>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setCompleting(null)}>
                Cancelar
              </Button>
              <Button disabled={!file} onClick={finish}>
                Confirmar realizada
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  )
}
