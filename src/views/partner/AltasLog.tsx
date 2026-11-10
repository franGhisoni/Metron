import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { Check, FileSignature, X } from 'lucide-react'
import { useDemo } from '@/store/store'
import { Avatar, Badge, Button, Field, Glass, Input, Modal, SectionHead, useToast } from '@/components/ui'
import { addMonths, fdate, money } from '@/lib/utils'
import type { Alta } from '@/lib/types'

export function Altas() {
  const { data, approveAlta, rejectAlta, today } = useDemo()
  const toast = useToast()
  const [rej, setRej] = useState<Alta | null>(null)
  const [reason, setReason] = useState('')
  const pending = data.altas.filter((a) => a.status === 'pendiente')
  const done = data.altas.filter((a) => a.status !== 'pendiente')
  return (
    <div>
      <SectionHead title="Altas pendientes" desc="Contratos firmados online que esperan la revisión de un socio. Al aprobar, se crea el cliente y queda pendiente su depósito inicial." />
      <div className="flex flex-col gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {pending.map((a) => (
            <motion.div key={a.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 120, transition: { duration: 0.35 } }}>
              <Glass className="grad-border p-5 sm:p-6">
                <div className="flex flex-wrap items-start gap-4">
                  <Avatar name={a.name} size={46} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-semibold">{a.name}</span>
                      <Badge tone="warn">Pendiente</Badge>
                    </div>
                    <div className="num text-xs text-mist">
                      {a.doc} · {a.email} · {a.phone}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="danger" onClick={() => { setReason(''); setRej(a) }}>
                      <X className="size-3.5" /> Rechazar
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        approveAlta(a.id)
                        toast({ title: 'Alta aprobada', body: `${a.name} ya es cliente. Su depósito inicial quedó en la bandeja de solicitudes.` })
                      }}
                    >
                      <Check className="size-3.5" /> Aprobar
                    </Button>
                  </div>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-4">
                  <Cell l="Capital inicial" v={money(a.capital, a.currency)} />
                  <Cell l="Plazo" v={`${a.months} meses`} />
                  <Cell l="Vencimiento estimado" v={fdate(addMonths(today, a.months))} />
                  <Cell l="Modalidad" v={a.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'} />
                </div>
                <div className="num mt-4 flex items-center gap-2 text-xs text-mist">
                  <FileSignature className="size-3.5 text-mint" /> Firmado con código por correo el {fdate(a.signedAt)} a las {a.signedAt.slice(11, 16)} desde la IP {a.ip}
                </div>
              </Glass>
            </motion.div>
          ))}
        </AnimatePresence>
        {pending.length === 0 && <Glass className="p-10 text-center text-mist">No hay altas pendientes.</Glass>}
      </div>
      {done.length > 0 && (
        <>
          <h3 className="mb-3 mt-10 text-lg font-semibold">Revisadas</h3>
          <div className="flex flex-col gap-2">
            {done.map((a) => (
              <Glass key={a.id} className="flex flex-wrap items-center gap-3 p-4">
                <Avatar name={a.name} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{a.name}</div>
                  <div className="num text-xs text-mist">{money(a.capital, a.currency)} · {a.months} meses{a.reason ? ` · Motivo: ${a.reason}` : ''}</div>
                </div>
                <Badge tone={a.status === 'aprobada' ? 'good' : 'alert'}>{a.status === 'aprobada' ? 'Aprobada' : 'Rechazada'}</Badge>
              </Glass>
            ))}
          </div>
        </>
      )}
      <Modal open={!!rej} onClose={() => setRej(null)} title="Rechazar alta" description={rej?.name}>
        <Field label="Motivo" hint="Se le informa al solicitante por correo.">
          <Input id="alta-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Por ejemplo: la documentación no coincide con los datos cargados" />
        </Field>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setRej(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 4}
            onClick={() => {
              rejectAlta(rej!.id, reason.trim())
              toast({ title: 'Alta rechazada' })
              setRej(null)
            }}
          >
            Rechazar
          </Button>
        </div>
      </Modal>
    </div>
  )
}

function Cell({ l, v }: { l: string; v: string }) {
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.03] px-3.5 py-2.5">
      <div className="text-[11px] text-mist">{l}</div>
      <div className="num font-semibold">{v}</div>
    </div>
  )
}

export function Bitacora() {
  const { data } = useDemo()
  return (
    <div>
      <SectionHead title="Bitácora" desc="Registro de cada acción: quién hizo qué y cuándo." />
      <Glass className="p-2 sm:p-3">
        <AnimatePresence initial={false}>
          {data.log.map((l) => (
            <motion.div key={l.id} layout initial={{ opacity: 0, backgroundColor: 'rgba(143,220,170,0.12)' }} animate={{ opacity: 1, backgroundColor: 'rgba(0,0,0,0)' }} transition={{ duration: 1 }} className="flex gap-3 rounded-xl px-3 py-3">
              <Avatar name={l.user === 'Sistema' ? 'S Y' : l.user} size={34} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-semibold">{l.user}</span>
                  <span className="text-sm text-fog">{l.action}</span>
                  <span className="num ml-auto text-xs text-mist">
                    {fdate(l.at)} {l.at.slice(11, 16)}
                  </span>
                </div>
                <div className="text-sm text-mist">{l.detail}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </Glass>
    </div>
  )
}
