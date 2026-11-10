import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Lenis from 'lenis'
import { ArrowRight, CalendarCheck2, ChevronDown, FileSignature, LineChart, Lock, Mail, MapPin, Phone, Repeat2, ShieldCheck, Sparkles, Wallet } from 'lucide-react'
import { BRAND } from '@/config'
import { useDemo } from '@/store/store'
import { aumAt } from '@/lib/ledger'
import { AnimatedNumber, Avatar, Button, Field, Glass, Input, Tilt, useToast } from '@/components/ui'
import { cn } from '@/lib/utils'
import { Wizard } from './Wizard'

const Hero3D = lazy(() => import('./Hero3D'))

const ease = [0.16, 1, 0.3, 1] as const

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div className={className} initial={{ opacity: 0, y: reduce ? 0 : 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, ease, delay }}>
      {children}
    </motion.div>
  )
}

function useLenis(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true })
    let raf = 0
    const loop = (t: number) => {
      lenis.raf(t)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      lenis.destroy()
    }
  }, [enabled])
}

function useLiteDevice() {
  return useMemo(() => {
    if (typeof window === 'undefined') return true
    const q = new URLSearchParams(window.location.search).get('lite')
    if (q) return q === '1'
    const cores = navigator.hardwareConcurrency ?? 4
    return window.innerWidth < 640 || cores <= 2
  }, [])
}

export function PublicSite() {
  const [wizard, setWizard] = useState(false)
  const reduce = useReducedMotion()
  const lite = useLiteDevice()
  useLenis(!reduce && !wizard)

  return (
    <div className="relative">
      {!wizard && (
        <>
      {/* Escena 3D fija detrás del contenido; con movimiento reducido se usa un orbe estático */}
      <div className="pointer-events-none fixed inset-0 z-0" aria-hidden>
        {reduce ? (
          <div className="absolute right-[8%] top-[18%] size-[38vmin] rounded-full opacity-70 blur-[2px]" style={{ background: 'radial-gradient(circle at 35% 30%, #e3f5e9, #5fc48c 40%, #0f766e 75%, transparent 76%)' }} />
        ) : (
          <Suspense fallback={null}>
            <Hero3D lite={lite} />
          </Suspense>
        )}
      </div>

      <Nav onStart={() => setWizard(true)} />
      <main className="relative z-10">
        <Hero onStart={() => setWizard(true)} />
        <Stats />
        <Partners />
        <Offer />
        <HowItWorks />
        <History />
        <FaqContact />
      </main>
      <Footer />

        </>
      )}
      <AnimatePresence>{wizard && <Wizard onClose={() => setWizard(false)} />}</AnimatePresence>
    </div>
  )
}

const wrap = 'mx-auto w-full max-w-6xl px-[max(16px,env(safe-area-inset-left,0px))] sm:px-6'

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-9 place-items-center rounded-xl bg-[image:var(--accent-grad)] on-mint font-display text-sm font-bold shadow-[0_0_24px_-4px_rgba(143,220,170,.8)]">{BRAND.short}</div>
      <div className="leading-tight">
        <div className="font-display text-[15px] font-semibold tracking-tight">{BRAND.name}</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mist">{BRAND.tagline}</div>
      </div>
    </div>
  )
}

function Nav({ onStart }: { onStart: () => void }) {
  const { setRole } = useDemo()
  const links = [
    ['Quiénes somos', 'quienes-somos'],
    ['Qué ofrecemos', 'que-ofrecemos'],
    ['Cómo funciona', 'como-funciona'],
    ['Preguntas', 'preguntas'],
  ]
  return (
    <header className="sticky z-40" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
      <div className={cn(wrap, 'pt-4')}>
        <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-ink-950/50 px-4 py-2.5 backdrop-blur-xl">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-fog lg:flex">
            {links.map(([l, id]) => (
              <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }} className="transition-colors hover:text-white">
                {l}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" className="hidden sm:inline-flex" onClick={() => setRole('cliente')}>
              <Lock className="size-3.5" /> Acceso clientes
            </Button>
            <Button size="sm" onClick={onStart}>
              Iniciar contrato
            </Button>
          </div>
        </div>
      </div>
    </header>
  )
}

function Hero({ onStart }: { onStart: () => void }) {
  const { setRole } = useDemo()
  const reduce = useReducedMotion()
  const words = 'Tu capital trabaja cada mes. Vos decidís qué hacer con lo que rinde.'.split(' ')
  return (
    <section className={cn(wrap, 'flex min-h-[86vh] flex-col justify-center pb-16 pt-14 sm:pt-20')}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mb-6 inline-flex w-fit items-center gap-2 rounded-full border border-white/12 bg-white/5 px-3 py-1.5 text-xs font-semibold text-fog backdrop-blur">
        <Sparkles className="size-3.5 text-mint" /> Reporte publicado cada día 29
      </motion.div>
      <h1 className="max-w-3xl text-[clamp(2.4rem,6.4vw,5.2rem)] font-bold leading-[1.02]">
        {words.map((w, i) => (
          <motion.span
            key={i}
            className={cn('mr-[0.24em] inline-block', (w.startsWith('Vos') || w.startsWith('rinde')) && 'text-grad')}
            initial={{ opacity: 0, y: reduce ? 0 : 24, filter: reduce ? 'none' : 'blur(8px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.55, ease, delay: 0.15 + i * 0.07 }}
          >
            {w}
          </motion.span>
        ))}
      </h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 + words.length * 0.07, duration: 0.5 }} className="mt-6 max-w-xl text-lg text-fog">
        {BRAND.name} administra tu capital con contratos de 13 a 15 meses. Cada 29 ves tu resultado y elegís si retirás el rendimiento o lo reinvertís.
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + words.length * 0.07, duration: 0.45 }} className="mt-9 flex flex-wrap gap-3">
        <Button size="lg" glowBorder onClick={onStart} className="rounded-2xl">
          Iniciar contrato <ArrowRight className="size-4" />
        </Button>
        <Button size="lg" variant="secondary" className="rounded-2xl" onClick={() => setRole('cliente')}>
          Acceso clientes
        </Button>
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.8 }} className="mt-16 flex items-center gap-2 text-xs text-mist">
        <ChevronDown className="size-4 animate-bounce" /> Scrolleá para conocernos
      </motion.div>
    </section>
  )
}

function Stats() {
  const { data, today } = useDemo()
  const aum = aumAt(data.movements, today)
  const active = data.contracts.filter((c) => c.status === 'activo').length
  const avg = data.closes.slice(-12).reduce((s, c) => s + c.rate, 0) / 12
  return (
    <section className={cn(wrap, 'pb-24')}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:grid-rows-2">
        <Reveal className="col-span-2 md:row-span-2">
          <Glass className="flex h-full flex-col justify-between p-6 sm:p-8">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Capital gestionado</div>
            <div>
              <AnimatedNumber value={aum / 1000} format={(v) => `USD ${Math.round(v).toLocaleString('es-AR')} mil`} className="block font-display text-[clamp(2.4rem,6vw,4.4rem)] font-bold leading-none text-white" />
              <p className="mt-3 max-w-sm text-sm text-fog">Capital de nuestros clientes bajo contrato, actualizado con cada cierre mensual.</p>
            </div>
          </Glass>
        </Reveal>
        <Reveal delay={0.08}>
          <Glass className="h-full p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Trayectoria</div>
            <AnimatedNumber value={9} format={(v) => `${Math.round(v)} años`} className="mt-3 block font-display text-4xl font-bold" />
          </Glass>
        </Reveal>
        <Reveal delay={0.14}>
          <Glass className="h-full p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Clientes activos</div>
            <AnimatedNumber value={active} format={(v) => `${Math.round(v)}`} className="mt-3 block font-display text-4xl font-bold" />
          </Glass>
        </Reveal>
        <Reveal delay={0.2} className="col-span-2">
          <Glass className="flex h-full items-center justify-between gap-4 p-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-mist">Rendimiento mensual promedio</div>
              <div className="mt-1 text-xs text-mist">Últimos 12 cierres. Rendimientos pasados no garantizan resultados futuros.</div>
            </div>
            <AnimatedNumber value={avg} format={(v) => `${v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`} className="font-display text-4xl font-bold text-grad" />
          </Glass>
        </Reveal>
      </div>
    </section>
  )
}

function Partners() {
  const { data } = useDemo()
  return (
    <section id="quienes-somos" className={cn(wrap, 'scroll-mt-24 pb-28')}>
      <Reveal>
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Quiénes somos</div>
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Cinco socios. Una sola forma de cuidar tu capital.</h2>
      </Reveal>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {data.partners.map((p, i) => (
          <Reveal key={p.id} delay={i * 0.07}>
            <Tilt className="h-full">
              <Glass className="flex h-full flex-col gap-4 p-5">
                <Avatar name={p.name} size={52} />
                <div>
                  <div className="font-display text-lg font-semibold leading-tight">{p.name}</div>
                  <div className="mt-1 text-xs font-semibold text-mint-soft">{p.role}</div>
                </div>
                <p className="text-sm text-mist">{p.bio}</p>
              </Glass>
            </Tilt>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function Offer() {
  const items = [
    { icon: Wallet, title: 'Gestión del capital', text: 'Tu capital queda invertido durante todo el contrato, con una estrategia que definen y supervisan los cinco socios.' },
    { icon: LineChart, title: 'Reporte mensual', text: 'Cada 29 publicamos el cierre. Ves el rendimiento del mes, el acumulado y la evolución de tu cuenta en tu portal.' },
    { icon: Repeat2, title: 'Retirás o reinvertís', text: 'Cada mes elegís qué hacer con el rendimiento: lo retirás o lo sumás al capital. Podés cambiar de modalidad cuando quieras.' },
  ]
  return (
    <section id="que-ofrecemos" className={cn(wrap, 'scroll-mt-24 pb-28')}>
      <Reveal>
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Qué ofrecemos</div>
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Simple de entender. Transparente cada mes.</h2>
      </Reveal>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {items.map((it, i) => (
          <Reveal key={it.title} delay={i * 0.1}>
            <Tilt className="h-full">
              <Glass className="flex h-full flex-col gap-5 p-7">
                <div className="grid size-12 place-items-center rounded-2xl border border-white/10 bg-white/5">
                  <it.icon className="size-5 text-mint" strokeWidth={1.6} />
                </div>
                <h3 className="text-2xl font-semibold">{it.title}</h3>
                <p className="text-fog">{it.text}</p>
              </Glass>
            </Tilt>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function HowItWorks() {
  const ref = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 75%', 'end 55%'] })
  const line = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  const steps = [
    { icon: FileSignature, title: 'Firmás el contrato', text: 'Completás tus datos online, elegís plazo y modalidad y firmás con un código que te llega por correo.' },
    { icon: Wallet, title: 'Depositás', text: 'Transferís el capital. Un socio confirma la recepción y tu contrato empieza a correr.' },
    { icon: CalendarCheck2, title: 'Cada 29 ves tu reporte', text: 'Publicamos el cierre del mes y lo ves en tu portal, con el detalle de cada movimiento.' },
    { icon: Repeat2, title: 'Retirás o reinvertís', text: 'Pedís el retiro del rendimiento o lo dejás crecer. El capital vuelve al vencimiento.' },
  ]
  return (
    <section id="como-funciona" className={cn(wrap, 'scroll-mt-24 pb-28')}>
      <Reveal>
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Cómo funciona</div>
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Cuatro pasos, sin letra chica.</h2>
      </Reveal>
      <div ref={ref} className="relative mt-12 pl-12 sm:pl-16">
        <div className="absolute bottom-2 left-[19px] top-2 w-[2px] rounded bg-white/8 sm:left-[27px]" />
        <motion.div className="absolute bottom-2 left-[19px] top-2 w-[2px] origin-top rounded bg-[image:linear-gradient(#b4e9c7,#8fdcaa)] shadow-[0_0_14px_rgba(143,220,170,.7)] sm:left-[27px]" style={{ scaleY: line }} />
        <div className="flex flex-col gap-6">
          {steps.map((s, i) => (
            <Reveal key={s.title} delay={0.05}>
              <div className="relative">
                <div className="absolute -left-12 top-4 grid size-10 place-items-center rounded-full border border-white/15 bg-ink-900 font-display text-sm font-bold sm:-left-16 sm:size-14 sm:text-base">
                  <span className="text-grad">{i + 1}</span>
                </div>
                <Glass className="flex flex-col gap-2 p-6 sm:flex-row sm:items-center sm:gap-6">
                  <s.icon className="size-6 shrink-0 text-brand-soft" strokeWidth={1.6} />
                  <div>
                    <h3 className="text-xl font-semibold">{s.title}</h3>
                    <p className="mt-1 text-fog">{s.text}</p>
                  </div>
                </Glass>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

function History() {
  const items = [
    ['2017', 'Federico Alonso y Mariana Castelli empiezan a gestionar capital propio con una estrategia común.'],
    ['2019', 'Se suman Gonzalo Ibarra y Paula Domínguez. Llegan los primeros clientes externos.'],
    ['2021', 'Nace el contrato de 13 a 15 meses con reporte mensual y elección de modalidad.'],
    ['2023', 'Ezequiel Vidal se incorpora como socio y se crea el fondo de emergencia.'],
    ['2026', 'Lanzamos la plataforma: portal de clientes, firma online y reportes cada 29.'],
  ]
  return (
    <section className={cn(wrap, 'pb-28')}>
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <Reveal>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Historia</div>
            <h2 className="mt-2 text-4xl font-bold sm:text-5xl">Crecimos de a un cliente.</h2>
          </Reveal>
          <ol className="mt-8 flex flex-col">
            {items.map(([y, t], i) => (
              <Reveal key={y} delay={i * 0.06}>
                <li className="grid grid-cols-[72px_1fr] gap-4 border-t border-white/8 py-4">
                  <span className="num font-display text-lg font-semibold text-grad">{y}</span>
                  <span className="text-fog">{t}</span>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
        <Reveal delay={0.1}>
          <Glass className="grad-border flex h-full flex-col justify-center gap-5 p-8 sm:p-10">
            <ShieldCheck className="size-8 text-mint" strokeWidth={1.5} />
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mist">Misión</div>
            <p className="font-display text-2xl font-semibold leading-snug sm:text-3xl">Hacer crecer el capital de cada cliente con reglas claras, información todos los meses y la cercanía de un equipo que conocés por su nombre.</p>
          </Glass>
        </Reveal>
      </div>
    </section>
  )
}

function FaqContact() {
  const toast = useToast()
  const [open, setOpen] = useState<number | null>(0)
  const faqs = [
    ['Puedo retirar mi capital antes del vencimiento', 'No. El capital queda invertido hasta el vencimiento del contrato, que dura entre 13 y 15 meses. Lo que sí podés retirar todos los meses es el rendimiento.'],
    ['Cuándo veo mis resultados', 'Cada día 29 los socios publican el cierre del mes. Lo ves en tu portal con el detalle del rendimiento y un reporte que podés descargar.'],
    ['Puedo sumar capital durante el contrato', 'Sí. Podés hacer aportes cuando quieras y quedan dentro del mismo contrato, con el mismo vencimiento.'],
    ['Cómo se hacen los depósitos y retiros', 'Los pedís desde tu portal. Un socio los aprueba y realiza la transferencia, y adjunta el comprobante. El sistema registra cada paso, pero nunca mueve dinero por su cuenta.'],
    ['Qué pasa al vencer el contrato', 'Te avisamos con anticipación. Podés renovar o pedir la devolución del capital, siempre con la aprobación de los socios.'],
  ]
  return (
    <section id="preguntas" className={cn(wrap, 'scroll-mt-24 pb-24')}>
      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <Reveal>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-mint-soft">Preguntas frecuentes</div>
            <h2 className="mt-2 text-4xl font-bold">Lo que más nos preguntan</h2>
          </Reveal>
          <div className="mt-8 flex flex-col gap-2">
            {faqs.map(([q, a], i) => (
              <Glass key={q} className="overflow-hidden">
                <button className="flex w-full items-center justify-between gap-4 p-5 text-left font-semibold" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                  {q}
                  <ChevronDown className={cn('size-4 shrink-0 text-mist transition-transform duration-300', open === i && 'rotate-180 text-mint')} />
                </button>
                <AnimatePresence initial={false}>
                  {open === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }}>
                      <p className="px-5 pb-5 text-fog">{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Glass>
            ))}
          </div>
        </div>
        <Reveal delay={0.1}>
          <Glass className="p-6 sm:p-8">
            <h3 className="text-2xl font-semibold">Hablemos</h3>
            <p className="mt-1 text-sm text-mist">Dejanos tus datos y un socio te contacta en el día.</p>
            <form
              className="mt-6 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault()
                ;(e.target as HTMLFormElement).reset()
                toast({ title: 'Recibimos tu consulta', body: 'Te escribimos dentro de las próximas horas hábiles.' })
              }}
            >
              <Field label="Nombre">
                <Input id="contact-name" required placeholder="Tu nombre" />
              </Field>
              <Field label="Correo">
                <Input id="contact-email" type="email" required placeholder="nombre@correo.com" />
              </Field>
              <Field label="Mensaje">
                <textarea id="contact-msg" rows={3} placeholder="Contanos qué te interesa" className="w-full rounded-xl border border-white/10 bg-ink-900/70 p-3.5 text-sm outline-none focus:border-mint/60" />
              </Field>
              <Button type="submit">Enviar consulta</Button>
            </form>
            <div className="mt-6 flex flex-col gap-2 border-t border-white/8 pt-5 text-sm text-fog">
              <span className="flex items-center gap-2"><Mail className="size-4 text-mist" /> {BRAND.email}</span>
              <span className="flex items-center gap-2"><Phone className="size-4 text-mist" /> {BRAND.phone}</span>
              <span className="flex items-center gap-2"><MapPin className="size-4 text-mist" /> {BRAND.address}</span>
            </div>
          </Glass>
        </Reveal>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="relative z-10 border-t border-white/8 bg-ink-950/70 pb-24 pt-10 backdrop-blur">
      <div className={cn(wrap, 'flex flex-col gap-6')}>
        <Logo />
        <p className="max-w-4xl text-xs leading-relaxed text-mist">
          {BRAND.name} es un grupo privado de gestión de capital. La información de este sitio es de carácter general y no constituye una oferta pública de valores ni una recomendación de inversión. Los rendimientos pasados no garantizan resultados futuros. Toda inversión implica riesgos, incluida la posible pérdida del capital. Las condiciones de cada contrato se rigen por el documento firmado por las partes. Texto legal de ejemplo para esta demo.
        </p>
        <div className="text-xs text-mist/70">© 2026 {BRAND.name}. Todos los derechos reservados.</div>
      </div>
    </footer>
  )
}
