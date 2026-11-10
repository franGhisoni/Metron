/* Composición del hero: vista previa del portal que flota, con gráfico que se dibuja y tarjetas en capas. */
import { animate, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import { useEffect, useRef } from 'react'
import { ArrowUpRight, CheckCircle2, FileCheck2 } from 'lucide-react'
import { introDelay } from '@/components/shell/Curtain'

const ease = [0.16, 1, 0.3, 1] as const

// serie ficticia: capital de un cliente en 14 cierres
const SERIES = [100, 102.1, 103.9, 105.2, 107.6, 109.1, 111.8, 113.2, 115.9, 117.4, 120.2, 122.5, 124.1, 127.3]
const W = 420
const H = 150
function pathFor(values: number[]) {
  const min = Math.min(...values) - 3
  const max = Math.max(...values) + 2
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - ((v - min) / (max - min)) * H])
  let d = `M ${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const cx = (x0 + x1) / 2
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`
  }
  return { d, last: pts[pts.length - 1] }
}

function Ticker({ to, delay, decimals = 2, prefix = '', suffix = '' }: { to: number; delay: number; decimals?: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const f = (v: number) => `${prefix}${v.toLocaleString('es-AR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`
    if (reduce) {
      el.textContent = f(to)
      return
    }
    const c = animate(0, to, { duration: 1.8, delay, ease, onUpdate: (v) => (el.textContent = f(v)) })
    return () => c.stop()
  }, [to, delay, decimals, prefix, suffix, reduce])
  return <span ref={ref} className="num" />
}

export function HeroVisual() {
  const reduce = useReducedMotion()
  const d0 = introDelay()
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 60, damping: 18 })
  const sy = useSpring(my, { stiffness: 60, damping: 18 })
  const rotY = useTransform(sx, [-1, 1], [-7, 7])
  const rotX = useTransform(sy, [-1, 1], [6, -6])
  const l1x = useTransform(sx, [-1, 1], [-18, 18])
  const l1y = useTransform(sy, [-1, 1], [-14, 14])
  const l2x = useTransform(sx, [-1, 1], [26, -26])
  const l2y = useTransform(sy, [-1, 1], [20, -20])
  const { scrollY } = useScroll()
  const scrollLift = useTransform(scrollY, [0, 700], [0, -90])
  const scrollFade = useTransform(scrollY, [200, 700], [1, 0.2])

  useEffect(() => {
    if (reduce) return
    const onMove = (e: PointerEvent) => {
      mx.set((e.clientX / window.innerWidth) * 2 - 1)
      my.set((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [reduce, mx, my])

  const { d, last } = pathFor(SERIES)

  return (
    <motion.div className="relative mx-auto w-full max-w-[520px] [perspective:1400px]" style={{ y: reduce ? 0 : scrollLift, opacity: reduce ? 1 : scrollFade }} aria-hidden>
      {/* halo */}
      <div className="absolute -inset-16 -z-10 rounded-full bg-[radial-gradient(closest-side,rgba(16,163,127,.18),transparent)] blur-2xl" />

      <motion.div style={{ rotateY: reduce ? 0 : rotY, rotateX: reduce ? 0 : rotX, transformStyle: 'preserve-3d' }} className="relative">
        {/* tarjeta principal */}
        <motion.div
          initial={{ opacity: 0, y: 60, rotateX: 18, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
          transition={{ duration: 1.3, delay: d0 + 0.35, ease }}
          className="glass overflow-hidden p-5 sm:p-6"
          style={{ boxShadow: '0 50px 100px -30px rgba(10,22,40,.35), 0 0 0 1px rgba(10,22,40,.04)' }}
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-mist">Tu capital hoy</div>
              <div className="mt-1.5 font-display text-[2rem] font-semibold leading-none tracking-tight">
                <Ticker to={127345.82} delay={d0 + 0.7} prefix="USD " />
              </div>
            </div>
            <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: d0 + 1.6, type: 'spring', stiffness: 300, damping: 18 }} className="flex items-center gap-1 rounded-full bg-[#0b6b4f]/10 px-2.5 py-1 text-xs font-semibold text-[#0b6b4f]">
              <ArrowUpRight className="size-3.5" /> <Ticker to={27.35} delay={d0 + 1.2} suffix="%" />
            </motion.div>
          </div>

          <div className="relative mt-6">
            <svg viewBox={`0 0 ${W} ${H + 8}`} className="w-full overflow-visible">
              <defs>
                <linearGradient id="hv-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0b6b4f" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#0b6b4f" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="hv-stroke" x1="0" x2="1">
                  <stop offset="0%" stopColor="#0b6b4f" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#0e7a5a" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map((g) => (
                <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="#e8ecf1" strokeDasharray="3 5" />
              ))}
              <motion.path d={`${d} L ${W} ${H + 8} L 0 ${H + 8} Z`} fill="url(#hv-fill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: d0 + 1.4, duration: 1 }} />
              <motion.path d={d} fill="none" stroke="url(#hv-stroke)" strokeWidth="2.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: d0 + 0.7, duration: 1.8, ease: [0.65, 0, 0.35, 1] }} />
              <motion.g initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: d0 + 2.4, type: 'spring', stiffness: 260, damping: 16 }} style={{ transformOrigin: `${last[0]}px ${last[1]}px` }}>
                <circle cx={last[0]} cy={last[1]} r="11" fill="#0b6b4f" opacity="0.12">
                  {!reduce && <animate attributeName="r" values="6;14;6" dur="2.4s" repeatCount="indefinite" />}
                </circle>
                <circle cx={last[0]} cy={last[1]} r="4.5" fill="#0b6b4f" stroke="#fff" strokeWidth="2" />
              </motion.g>
            </svg>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[#eef1f5] pt-4 text-[11px]">
            {[
              ['Rendimiento oct', '2,14%'],
              ['Modalidad', 'Reinversión'],
              ['Vence', '15/02/2027'],
            ].map(([k, v], i) => (
              <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d0 + 1.5 + i * 0.1, duration: 0.6, ease }}>
                <div className="text-mist">{k}</div>
                <div className="num mt-0.5 text-[13px] font-semibold">{v}</div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* tarjeta flotante: cierre publicado */}
        <motion.div style={{ x: reduce ? 0 : l1x, y: reduce ? 0 : l1y, translateZ: 60 }} className="absolute -left-6 -top-8 sm:-left-14">
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: d0 + 1.0, duration: 1, ease }}
            className="glass flex items-center gap-3 px-4 py-3"
            style={{ boxShadow: '0 24px 50px -20px rgba(10,22,40,.35)' }}
          >
            <div className="grid size-9 place-items-center rounded-lg bg-[#0a1628] text-[#6fd3a8]">
              <FileCheck2 className="size-4" />
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold">Cierre publicado</div>
              <div className="text-[11px] text-mist">29/10/2026 · Reporte listo</div>
            </div>
          </motion.div>
        </motion.div>

        {/* tarjeta flotante: retiro aprobado */}
        <motion.div style={{ x: reduce ? 0 : l2x, y: reduce ? 0 : l2y, translateZ: 90 }} className="absolute -bottom-10 -right-4 sm:-right-12">
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: d0 + 1.9, duration: 1, ease }}
            className="glass flex items-center gap-3 px-4 py-3"
            style={{ boxShadow: '0 24px 50px -20px rgba(10,22,40,.35)' }}
          >
            <span className="pulse-ring grid size-9 place-items-center rounded-full bg-[#0b6b4f]/10 text-[#0b6b4f]">
              <CheckCircle2 className="size-4" />
            </span>
            <div className="leading-tight">
              <div className="text-xs font-semibold">Retiro aprobado</div>
              <div className="num text-[11px] text-mist">USD 1.800,00 · Rendimiento</div>
            </div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  )
}
