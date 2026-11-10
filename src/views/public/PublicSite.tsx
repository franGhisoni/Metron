import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Lenis from 'lenis'
import { ArrowRight, CalendarCheck2, ChevronDown, FileSignature, LineChart, Lock, Mail, MapPin, Phone, Repeat2, ShieldCheck, Wallet } from 'lucide-react'
import { BRAND } from '@/config'
import { useDemo } from '@/store/store'
import { aumAt } from '@/lib/ledger'
import { AnimatedNumber, Avatar, Button, Field, Glass, Input, Tilt, useToast } from '@/components/ui'
import { cn } from '@/lib/utils'
import { Wizard } from './Wizard'
import { HeroVisual } from './HeroVisual'
import { introDelay } from '@/components/shell/Curtain'

const ease = [0.16, 1, 0.3, 1] as const

function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : 44, filter: reduce ? 'none' : 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: 1, ease, delay }}
    >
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

export function PublicSite() {
  const [wizard, setWizard] = useState(false)
  const reduce = useReducedMotion()
  useLenis(!reduce && !wizard)

  return (
    <div className="relative">
      {!wizard && (
        <>
      <ScrollProgress />
      <Nav onStart={() => setWizard(true)} />
      <main className="relative z-10">
        <Hero onStart={() => setWizard(true)} />
        <Marquee />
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
      <div className="grid size-9 place-items-center rounded-xl bg-[image:var(--accent-grad)] on-dark text-white font-display text-sm font-bold">{BRAND.short}</div>
      <div className="leading-tight">
        <div className="font-display text-[15px] font-semibold tracking-tight">{BRAND.name}</div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-mist">{BRAND.tagline}</div>
      </div>
    </div>
  )
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const x = useSpring(scrollYProgress, { stiffness: 140, damping: 30 })
  return <motion.div className="fixed left-0 right-0 top-0 z-[60] h-[2px] origin-left bg-[image:var(--accent-grad)]" style={{ scaleX: x }} />
}

function Nav({ onStart }: { onStart: () => void }) {
  const { setRole } = useDemo()
  const [scrolled, setScrolled] = useState(false)
  const [hover, setHover] = useState<string | null>(null)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  const links = [
    ['Quiénes somos', 'quienes-somos'],
    ['Qué ofrecemos', 'que-ofrecemos'],
    ['Cómo funciona', 'como-funciona'],
    ['Preguntas', 'preguntas'],
  ]
  return (
    <motion.header
      className="sticky z-40"
      style={{ top: 'env(safe-area-inset-top, 0px)' }}
      initial={{ y: -30, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.9, delay: introDelay() + 0.1, ease }}
    >
      <div className={cn('mx-auto w-full px-[max(16px,env(safe-area-inset-left,0px))] pt-4 transition-[max-width] duration-700 ease-[cubic-bezier(.16,1,.3,1)] sm:px-6', scrolled ? 'max-w-5xl' : 'max-w-6xl')}>
        <div
          className={cn(
            'flex items-center justify-between rounded-2xl border px-4 py-2.5 backdrop-blur-xl transition-all duration-700 ease-[cubic-bezier(.16,1,.3,1)]',
            scrolled ? 'border-[#e3e8ee] bg-[#ffffff]/80 shadow-[0_20px_40px_-24px_rgba(10,22,40,.35)]' : 'border-transparent bg-transparent',
          )}
        >
          <Logo />
          <nav className="hidden items-center text-sm text-fog lg:flex" onMouseLeave={() => setHover(null)}>
            {links.map(([l, id]) => (
              <a
                key={id}
                href={`#${id}`}
                onMouseEnter={() => setHover(id)}
                onClick={(e) => {
                  e.preventDefault()
                  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
                }}
                className="relative px-3.5 py-1.5 transition-colors hover:text-white"
              >
                {hover === id && <motion.span layoutId="nav-hover" className="absolute inset-0 rounded-lg bg-[#0f1b2d]/[0.05]" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                <span className="relative">{l}</span>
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
    </motion.header>
  )
}

/** Línea de titular que sube desde atrás de una máscara. */
function MaskLine({ children, delay, className }: { children: ReactNode; delay: number; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <span className="block overflow-hidden pb-[0.12em] -mb-[0.12em]">
      <motion.span className={cn('block', className)} initial={{ y: reduce ? 0 : '105%', rotate: reduce ? 0 : 2 }} animate={{ y: 0, rotate: 0 }} transition={{ duration: 1.1, delay, ease }}>
        {children}
      </motion.span>
    </span>
  )
}

function Hero({ onStart }: { onStart: () => void }) {
  const { setRole } = useDemo()
  const d0 = introDelay()
  return (
    <section className={cn(wrap, 'grid min-h-[88vh] items-center gap-16 pb-20 pt-12 sm:pt-16 lg:grid-cols-[1.2fr_1fr] lg:gap-10')}>
      <div>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: d0 + 0.1, ease }} className="mb-7 inline-flex w-fit items-center gap-2.5 rounded-full border border-[#e3e8ee] bg-[#ffffff]/70 py-1 pl-1 pr-3 text-xs font-medium text-fog shadow-sm backdrop-blur">
          <span className="rounded-full bg-[#0a1628] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6fd3a8]">Nuevo</span>
          Reporte publicado cada día 29
        </motion.div>
        <h1 className="max-w-3xl text-[clamp(2.5rem,3.9vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.04em] hero-h1">
          <MaskLine delay={d0 + 0.15}>Tu capital trabaja</MaskLine>
          <MaskLine delay={d0 + 0.23}>cada mes. Vos decidís</MaskLine>
          <MaskLine delay={d0 + 0.31}>qué hacer con lo que</MaskLine>
          <MaskLine delay={d0 + 0.39}>
            <span className="serif text-grad pr-2 text-[1.18em] leading-none">rinde.</span>
          </MaskLine>
        </h1>
        <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d0 + 0.7, duration: 0.9, ease }} className="mt-7 max-w-xl text-lg leading-relaxed text-fog">
          {BRAND.name} administra tu capital con contratos de 13 a 15 meses. Cada 29 ves tu resultado y elegís si retirás el rendimiento o lo reinvertís.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d0 + 0.85, duration: 0.9, ease }} className="mt-10 flex flex-wrap gap-3">
          <Button size="lg" onClick={onStart} className="group rounded-xl">
            Iniciar contrato <ArrowRight className="size-4 transition-transform duration-500 group-hover:translate-x-1" />
          </Button>
          <Button size="lg" variant="secondary" className="rounded-xl !bg-[#ffffff] shadow-sm hover:!bg-[#f8fafb]" onClick={() => setRole('cliente')}>
            Acceso clientes
          </Button>
        </motion.div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: d0 + 1.6 }} className="mt-14 flex items-center gap-3 text-xs text-mist">
          <span className="relative h-9 w-[22px] rounded-full border border-[#cbd3de]">
            <motion.span className="absolute left-1/2 top-2 h-2 w-[3px] -translate-x-1/2 rounded-full bg-[#0b6b4f]" animate={{ y: [0, 10, 0], opacity: [1, 0.2, 1] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
          </span>
          Scrolleá para conocernos
        </motion.div>
      </div>
      <div className="hidden py-10 sm:block">
        <HeroVisual />
      </div>
    </section>
  )
}

function Marquee() {
  const items = ['Contratos de 13 a 15 meses', 'Cierre mensual cada 29', 'Retirás o reinvertís el rendimiento', 'Fondo de emergencia', 'Firma online con código', 'Cada movimiento con comprobante', 'Cinco socios a cargo']
  const row = [...items, ...items]
  return (
    <motion.div initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true }} transition={{ duration: 1.2 }} className="fade-x relative z-10 mb-24 overflow-hidden border-y border-[#e3e8ee] bg-[#ffffff]/60 py-5 backdrop-blur">
      <div className="marquee">
        {row.map((t, i) => (
          <span key={i} className="flex shrink-0 items-center gap-10 pr-10 text-sm font-medium text-fog">
            {t}
            <span className="size-1.5 rotate-45 bg-[#0b6b4f]/60" />
          </span>
        ))}
      </div>
    </motion.div>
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
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Cinco socios. Una sola forma de <span className="serif text-[1.1em] text-[#0b6b4f]">cuidar</span> tu capital.</h2>
      </Reveal>
      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {data.partners.map((p, i) => (
          <Reveal key={p.id} delay={i * 0.07}>
            <Tilt className="h-full">
              <Glass className="lift flex h-full flex-col gap-4 p-5">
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
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Simple de entender. <span className="serif text-[1.1em] text-[#0b6b4f]">Transparente</span> cada mes.</h2>
      </Reveal>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {items.map((it, i) => (
          <Reveal key={it.title} delay={i * 0.1}>
            <Tilt className="group h-full">
              <Glass className="lift flex h-full flex-col gap-5 p-7">
                <div className="grid size-12 place-items-center rounded-2xl bg-[#0a1628] text-[#6fd3a8] shadow-[0_10px_24px_-10px_rgba(10,22,40,.6)] transition-transform duration-700 ease-[cubic-bezier(.16,1,.3,1)] group-hover:rotate-[-6deg] group-hover:scale-110">
                  <it.icon className="size-5" strokeWidth={1.6} />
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
        <h2 className="mt-2 max-w-2xl text-4xl font-bold sm:text-5xl">Cuatro pasos, <span className="serif text-[1.1em] text-[#0b6b4f]">sin letra chica.</span></h2>
      </Reveal>
      <div ref={ref} className="relative mt-12 pl-12 sm:pl-16">
        <div className="absolute bottom-2 left-[19px] top-2 w-[2px] rounded bg-white/8 sm:left-[27px]" />
        <motion.div className="absolute bottom-2 left-[19px] top-2 w-[2px] origin-top rounded bg-[#0b6b4f] sm:left-[27px]" style={{ scaleY: line }} />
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
            <h2 className="mt-2 text-4xl font-bold sm:text-5xl">Crecimos de a <span className="serif text-[1.1em] text-[#0b6b4f]">un cliente.</span></h2>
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
