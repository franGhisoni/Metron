import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { BRAND } from '@/config'
import type { Role } from '@/store/store'

const ease = [0.76, 0, 0.24, 1] as const
const LABEL: Record<Role, string> = { visitante: 'Sitio institucional', cliente: 'Portal de clientes', socio: 'Panel de socios' }

/** Marca que se dibuja al abrir la demo. */
function Mark({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden>
      <motion.rect x="2" y="2" width="60" height="60" rx="16" stroke="#6fd3a8" strokeWidth="1.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease }} />
      <motion.path d="M16 44 L26 30 L34 37 L48 20" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.35, ease }} />
      <motion.circle cx="48" cy="20" r="3.5" fill="#6fd3a8" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.1, type: 'spring', stiffness: 400, damping: 18 }} />
    </svg>
  )
}

/** Intro al cargar y cortina de transición al cambiar de vista. */
export function Curtain({ role }: { role: Role }) {
  const reduce = useReducedMotion()
  const [intro, setIntro] = useState(!reduce)
  const [wipe, setWipe] = useState<{ key: number; role: Role } | null>(null)
  const first = useRef(true)

  useEffect(() => {
    if (!intro) return
    const t = setTimeout(() => setIntro(false), 1900)
    return () => clearTimeout(t)
  }, [intro])

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (reduce) return
    const key = Date.now()
    setWipe({ key, role })
    const t = setTimeout(() => setWipe((w) => (w?.key === key ? null : w)), 1250)
    return () => clearTimeout(t)
  }, [role, reduce])

  return (
    <>
      <AnimatePresence>
        {intro && (
          <motion.div
            key="intro"
            className="on-dark fixed inset-0 z-[120] grid place-items-center bg-[#0a1628]"
            exit={{ clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: 0.9, ease }}
          >
            <div className="sidebar-glow" />
            <div className="relative flex flex-col items-center gap-6">
              <Mark size={72} />
              <div className="overflow-hidden text-center">
                <motion.div initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }} className="font-display text-3xl font-semibold tracking-tight">
                  {BRAND.name}
                </motion.div>
              </div>
              <div className="h-px w-40 overflow-hidden bg-white/10">
                <motion.div className="h-full bg-[#6fd3a8]" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.4, delay: 0.3, ease }} style={{ originX: 0 }} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {wipe && (
          <motion.div
            key={wipe.key}
            className="on-dark pointer-events-none fixed inset-0 z-[110] grid place-items-center bg-[#0a1628]"
            initial={{ clipPath: 'inset(100% 0 0 0)' }}
            animate={{ clipPath: ['inset(100% 0 0 0)', 'inset(0% 0 0 0)', 'inset(0% 0 0 0)', 'inset(0 0 100% 0)'] }}
            transition={{ duration: 1.2, times: [0, 0.38, 0.6, 1], ease }}
          >
            <div className="sidebar-glow" />
            <motion.div className="relative flex flex-col items-center gap-3" initial={{ opacity: 0, y: 16 }} animate={{ opacity: [0, 1, 1, 0], y: [16, 0, 0, -16] }} transition={{ duration: 1.2, times: [0.15, 0.4, 0.6, 0.85] }}>
              <div className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#6fd3a8]">{BRAND.name}</div>
              <div className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{LABEL[wipe.role]}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** Retardo para animaciones de entrada mientras la intro está visible (solo en la primera carga). */
export const introDelay = () => (typeof performance !== 'undefined' && performance.now() < 2600 ? 1.5 : 0)
