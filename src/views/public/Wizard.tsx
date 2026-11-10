import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, Check, Globe, Mail, ShieldCheck, X } from 'lucide-react'
import { BRAND, DEMO_TODAY } from '@/config'
import { useDemo } from '@/store/store'
import { Button, Field, Glass, Input, Select } from '@/components/ui'
import { addMonths, cn, fdate, money, type Currency } from '@/lib/utils'
import type { Modality } from '@/lib/types'

const STEPS = ['Tus datos', 'Condiciones', 'Contrato', 'Firma', 'Listo']

interface Form {
  name: string
  doc: string
  email: string
  phone: string
  months: 13 | 14 | 15
  currency: Currency
  capital: string
  modality: Modality
}

export function Wizard({ onClose }: { onClose: () => void }) {
  const { submitAlta, setRole } = useDemo()
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [f, setF] = useState<Form>({ name: 'Lautaro Giménez', doc: '20-35118460-7', email: 'lautaro.gimenez@correo.com.ar', phone: '+54 9 11 5402-7713', months: 14, currency: 'USD', capital: '25000', modality: 'reinvertir' })
  const [readAll, setReadAll] = useState(false)
  const [code, setCode] = useState('')
  const [signedAt, setSignedAt] = useState<string | null>(null)
  const ip = '181.46.203.118'
  const capital = Number(f.capital.replace(/\./g, '').replace(',', '.')) || 0
  const maturity = addMonths(DEMO_TODAY, f.months)

  const go = (n: number) => {
    setDir(n > step ? 1 : -1)
    setStep(n)
  }
  const valid0 = f.name.trim().length > 3 && f.doc.trim().length >= 7 && /@/.test(f.email) && f.phone.trim().length > 6
  const valid1 = capital >= 5000

  const sign = () => {
    const now = new Date()
    const stamp = `${DEMO_TODAY}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
    setSignedAt(stamp)
    submitAlta({ name: f.name, doc: f.doc, email: f.email, phone: f.phone, months: f.months, currency: f.currency, capital, modality: f.modality, signedAt: stamp, ip })
    setTimeout(() => go(4), 1500)
  }

  return createPortal(
    <motion.div className="fixed inset-0 z-[75] overflow-y-auto" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} data-lenis-prevent>
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col px-4 pb-28 pt-6 sm:pt-12">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Alta online · {BRAND.name}</div>
            <h2 className="mt-1 text-2xl font-bold sm:text-3xl">Iniciá tu contrato</h2>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-mist hover:bg-white/10 hover:text-white" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </div>

        {/* barra de progreso */}
        <div className="mb-2 flex justify-between text-[11px] font-semibold text-mist">
          {STEPS.map((s, i) => (
            <span key={s} className={cn('transition-colors', i <= step && 'text-white')}>
              <span className="hidden sm:inline">{i + 1}. </span>
              {s}
            </span>
          ))}
        </div>
        <div className="mb-8 h-1.5 overflow-hidden rounded-full bg-white/8">
          <motion.div className="h-full rounded-full bg-[image:var(--accent-grad)] on-mint shadow-[0_0_16px_rgba(143,220,170,.7)]" animate={{ width: `${((step + 1) / STEPS.length) * 100}%` }} transition={{ type: 'spring', stiffness: 140, damping: 22 }} />
        </div>

        <div className="relative">
          <AnimatePresence mode="wait" custom={dir}>
            <motion.div
              key={step}
              custom={dir}
              initial={{ opacity: 0, x: dir * 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -60 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            >
              {step === 0 && (
                <Card title="Datos personales y de contacto" desc="Los usamos para generar tu contrato y avisarte de cada cierre.">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nombre y apellido" className="sm:col-span-2">
                      <Input id="w-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
                    </Field>
                    <Field label="DNI o CUIT">
                      <Input id="w-doc" value={f.doc} onChange={(e) => setF({ ...f, doc: e.target.value })} />
                    </Field>
                    <Field label="Teléfono">
                      <Input id="w-phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
                    </Field>
                    <Field label="Correo" className="sm:col-span-2" hint="Ahí te llega el código para firmar.">
                      <Input id="w-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
                    </Field>
                  </div>
                  <Nav next={() => go(1)} nextDisabled={!valid0} />
                </Card>
              )}
              {step === 1 && (
                <Card title="Condiciones del contrato" desc="El capital queda invertido hasta el vencimiento. El rendimiento lo podés retirar o reinvertir cada mes.">
                  <div className="flex flex-col gap-5">
                    <Field label="Duración">
                      <div className="grid grid-cols-3 gap-2">
                        {([13, 14, 15] as const).map((m) => (
                          <button key={m} onClick={() => setF({ ...f, months: m })} className={cn('rounded-xl border px-3 py-3 text-sm font-semibold transition', f.months === m ? 'border-mint/60 bg-mint/10 text-white' : 'border-white/10 text-fog hover:border-white/25')}>
                            {m} meses
                          </button>
                        ))}
                      </div>
                    </Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Moneda">
                        <Select id="w-cur" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value as Currency })}>
                          <option value="USD">Dólares (USD)</option>
                          <option value="ARS">Pesos (ARS)</option>
                        </Select>
                      </Field>
                      <Field label="Capital inicial" error={!valid1 && f.capital ? 'El capital mínimo es de 5.000.' : undefined}>
                        <Input id="w-cap" inputMode="decimal" value={f.capital} onChange={(e) => setF({ ...f, capital: e.target.value.replace(/[^\d.,]/g, '') })} className="num" />
                      </Field>
                    </div>
                    <Field label="Modalidad del rendimiento">
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(
                          [
                            ['reinvertir', 'Reinvertir', 'El rendimiento se suma al capital cada mes.'],
                            ['retirar', 'Retirar', 'El rendimiento queda disponible para pedir el retiro.'],
                          ] as const
                        ).map(([v, l, d]) => (
                          <button key={v} onClick={() => setF({ ...f, modality: v })} className={cn('rounded-xl border p-4 text-left transition', f.modality === v ? 'border-mint/60 bg-mint/10' : 'border-white/10 hover:border-white/25')}>
                            <div className="font-semibold">{l}</div>
                            <div className="mt-1 text-xs text-mist">{d}</div>
                          </button>
                        ))}
                      </div>
                    </Field>
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                      <span className="text-sm text-fog">Vencimiento calculado</span>
                      <span className="num font-display text-lg font-semibold">{fdate(maturity)}</span>
                    </div>
                  </div>
                  <Nav back={() => go(0)} next={() => go(2)} nextDisabled={!valid1} />
                </Card>
              )}
              {step === 2 && (
                <Card title="Leé tu contrato" desc="Para continuar, llegá hasta el final del texto.">
                  <ContractText f={f} capital={capital} maturity={maturity} onEnd={() => setReadAll(true)} />
                  <div className={cn('mt-3 text-xs transition-colors', readAll ? 'text-good' : 'text-mist')}>{readAll ? 'Leíste el contrato completo.' : 'Scrolleá hasta el final para habilitar la firma.'}</div>
                  <Nav back={() => go(1)} next={() => go(3)} nextDisabled={!readAll} nextLabel="Ir a la firma" />
                </Card>
              )}
              {step === 3 && (
                <Card title="Firmá con tu código" desc={<>Te enviamos un código de 6 dígitos a <span className="text-white">{f.email}</span>.</>}>
                  <AnimatePresence mode="wait">
                    {!signedAt ? (
                      <motion.div key="code" exit={{ opacity: 0, scale: 0.96 }}>
                        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-fog">
                          <Mail className="size-5 shrink-0 text-mint" /> Revisá tu correo. En esta demo cualquier código de 6 dígitos funciona.
                        </div>
                        <CodeInput value={code} onChange={setCode} />
                        <div className="mt-5 grid gap-2 rounded-xl border border-white/8 p-4 text-xs text-mist sm:grid-cols-3">
                          <span className="flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Se registra fecha y hora</span>
                          <span className="flex items-center gap-1.5"><Globe className="size-3.5" /> IP {ip}</span>
                          <span className="flex items-center gap-1.5"><Mail className="size-3.5" /> Validación por correo</span>
                        </div>
                        <Nav back={() => go(2)} next={sign} nextDisabled={code.length !== 6} nextLabel="Firmar contrato" />
                      </motion.div>
                    ) : (
                      <motion.div key="seal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-6 text-center">
                        <Seal />
                        <div className="mt-5 font-display text-2xl font-semibold">Contrato firmado</div>
                        <div className="num mt-2 text-sm text-mist">
                          {fdate(signedAt)} · {signedAt.slice(11, 19)} · IP {ip}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Card>
              )}
              {step === 4 && (
                <Card title="Recibimos tu alta" desc="Un socio la va a revisar y te avisamos por correo.">
                  <div className="flex flex-col gap-3 text-sm">
                    <Row l="Titular" v={f.name} />
                    <Row l="Capital inicial" v={money(capital, f.currency)} />
                    <Row l="Plazo" v={`${f.months} meses, vence el ${fdate(maturity)}`} />
                    <Row l="Modalidad" v={f.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'} />
                    <Row l="Firma" v={`${fdate(signedAt!)} ${signedAt!.slice(11, 16)} · IP ${ip}`} />
                  </div>
                  <div className="mt-6 rounded-xl border border-mint/25 bg-mint/8 p-4 text-sm text-fog">
                    Próximo paso: cuando el alta esté aprobada, te enviamos los datos para transferir el capital. Tu contrato empieza a correr cuando confirmamos el depósito.
                  </div>
                  <div className="mt-6 flex flex-wrap justify-end gap-2">
                    <Button variant="secondary" onClick={onClose}>
                      Volver al sitio
                    </Button>
                    <Button
                      onClick={() => {
                        onClose()
                        setRole('socio')
                      }}
                    >
                      Ver el alta como socio <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </Card>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>,
    document.body,
  )
}

function Card({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <Glass className="p-6 sm:p-8">
      <h3 className="text-xl font-semibold">{title}</h3>
      {desc && <p className="mt-1 text-sm text-mist">{desc}</p>}
      <div className="mt-6">{children}</div>
    </Glass>
  )
}

function Nav({ back, next, nextDisabled, nextLabel = 'Continuar' }: { back?: () => void; next: () => void; nextDisabled?: boolean; nextLabel?: string }) {
  return (
    <div className="mt-8 flex items-center justify-between gap-3">
      {back ? (
        <Button variant="ghost" onClick={back}>
          <ArrowLeft className="size-4" /> Atrás
        </Button>
      ) : (
        <span />
      )}
      <Button onClick={next} disabled={nextDisabled} glowBorder={!nextDisabled}>
        {nextLabel} <ArrowRight className="size-4" />
      </Button>
    </div>
  )
}

function Row({ l, v }: { l: string; v: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 border-b border-white/8 pb-2.5">
      <span className="text-mist">{l}</span>
      <span className="num font-semibold">{v}</span>
    </div>
  )
}

function CodeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className="relative mt-6" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        id="w-code"
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label="Código de 6 dígitos"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="absolute inset-0 opacity-0"
      />
      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <motion.div
            key={i}
            animate={{ scale: value[i] ? [1, 1.08, 1] : 1 }}
            className={cn('num grid h-14 place-items-center rounded-xl border bg-ink-900/70 font-display text-2xl font-semibold', value.length === i ? 'border-mint/70 shadow-[0_0_0_3px_rgba(143,220,170,.15)]' : 'border-white/10')}
          >
            {value[i] ?? ''}
          </motion.div>
        ))}
      </div>
    </div>
  )
}

function Seal() {
  return (
    <div className="relative grid size-32 place-items-center">
      <motion.div className="absolute inset-0 rounded-full bg-[image:var(--accent-grad)] on-mint opacity-30 blur-2xl" initial={{ scale: 0.4 }} animate={{ scale: [0.4, 1.3, 1] }} transition={{ duration: 0.9 }} />
      <motion.div className="absolute inset-0 rounded-full border-2 border-dashed border-mint/50" initial={{ rotate: -90, scale: 1.6, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }} transition={{ delay: 0.45, type: 'spring', stiffness: 180, damping: 14 }} />
      <svg viewBox="0 0 52 52" className="relative size-20">
        <motion.circle cx="26" cy="26" r="24" fill="none" stroke="url(#sg)" strokeWidth="2.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5 }} />
        <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.4, duration: 0.4, ease: 'easeOut' }} />
        <defs>
          <linearGradient id="sg" x1="0" x2="1">
            <stop offset="0" stopColor="#b4e9c7" />
            <stop offset="1" stopColor="#8fdcaa" />
          </linearGradient>
        </defs>
      </svg>
      <Check className="hidden" />
    </div>
  )
}

function ContractText({ f, capital, maturity, onEnd }: { f: Form; capital: number; maturity: string; onEnd: () => void }) {
  const clauses = useMemo(
    () => [
      ['Primera. Objeto', `${f.name}, DNI o CUIT ${f.doc} (en adelante, "el Cliente"), entrega a ${BRAND.name} (en adelante, "el Grupo") la suma de ${money(capital, f.currency)} para que el Grupo la administre según la estrategia definida por sus socios.`],
      ['Segunda. Plazo', `El contrato tiene una duración de ${f.months} meses contados desde la fecha de acreditación del depósito inicial. Vence el ${fdate(maturity)}, salvo que el depósito se acredite en otra fecha, en cuyo caso el vencimiento se corre en igual cantidad de días.`],
      ['Tercera. Capital', 'El capital permanece invertido hasta el vencimiento y no puede retirarse antes de esa fecha. El Cliente puede realizar aportes adicionales durante la vigencia, que se suman al capital del mismo contrato y comparten su vencimiento.'],
      ['Cuarta. Rendimiento', `El Grupo publica el resultado del mes cada día 29 en el portal del Cliente. El Cliente elige la modalidad "${f.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'}" y puede cambiarla con una solicitud desde el portal, que rige a partir del cierre siguiente a su aprobación.`],
      ['Quinta. Depósitos y retiros', 'Cada depósito y cada retiro se solicita desde el portal. Un socio lo aprueba y lo realiza mediante transferencia bancaria a una cuenta a nombre del Cliente, y adjunta el comprobante. El portal registra la solicitud, la aprobación, la ejecución y el comprobante.'],
      ['Sexta. Información', 'El Cliente tiene acceso permanente al detalle de sus movimientos, reportes mensuales y al presente contrato firmado. Los saldos surgen de los movimientos registrados; toda corrección se informa como un ajuste con su motivo.'],
      ['Séptima. Riesgos', 'El Cliente declara conocer que toda inversión implica riesgos y que los rendimientos pasados no garantizan resultados futuros. El rendimiento mensual puede variar e incluso ser inferior al de meses anteriores.'],
      ['Octava. Vencimiento y renovación', 'Con al menos 30 días de anticipación al vencimiento, el Grupo informará al Cliente las opciones de renovación o devolución del capital. La devolución se realiza dentro de los 5 días hábiles posteriores al vencimiento.'],
      ['Novena. Firma electrónica', 'Las partes acuerdan que la firma mediante código enviado al correo del Cliente tiene plena validez. Se registran la fecha, la hora y la dirección IP desde la que se firma.'],
      ['Décima. Jurisdicción', 'Para cualquier controversia, las partes se someten a los tribunales ordinarios de la Ciudad Autónoma de Buenos Aires, con renuncia a cualquier otro fuero.'],
    ],
    [f, capital, maturity],
  )
  return (
    <div
      data-lenis-prevent
      onScroll={(e) => {
        const el = e.currentTarget
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 12) onEnd()
      }}
      className="scroll-thin h-80 overflow-y-auto rounded-xl border border-white/10 bg-ink-950/60 p-5 text-sm leading-relaxed text-fog"
    >
      <div className="mb-4 text-center">
        <div className="font-display text-base font-semibold text-white">Contrato de administración de capital</div>
        <div className="text-xs text-mist">Modelo de ejemplo para la demo</div>
      </div>
      {clauses.map(([t, c]) => (
        <p key={t} className="mb-4">
          <span className="font-semibold text-white">{t}. </span>
          {c}
        </p>
      ))}
      <p className="mt-6 text-center text-xs text-mist">Fin del contrato</p>
    </div>
  )
}
