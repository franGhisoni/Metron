import { motion } from 'motion/react'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useDemo, type Role } from '@/store/store'
import { useToast } from '@/components/ui'
import { cn } from '@/lib/utils'
import { LiquidGlassBackground } from './LiquidGlass'

export function Background() {
  return (
    <>
      <div className="aurora" aria-hidden />
      <LiquidGlassBackground />
      <div className="noise" aria-hidden />
    </>
  )
}

const ROLES: { value: Role; label: string }[] = [
  { value: 'visitante', label: 'Visitante' },
  { value: 'cliente', label: 'Cliente' },
  { value: 'socio', label: 'Socio' },
]

/** Selector fijo "Ver como", chip de demo y reinicio. */
export function RoleSwitcher() {
  const { role, setRole, reset } = useDemo()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  return (
    <div
      className="no-print fixed z-[90] flex items-center gap-2 rounded-2xl border border-white/12 bg-ink-900/80 p-1.5 shadow-2xl backdrop-blur-xl"
      style={{ right: 'max(12px, env(safe-area-inset-right, 0px))', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
    >
      <span className="inline-flex items-center gap-1.5 rounded-lg pl-1.5 text-[11px] font-semibold text-mist md:px-2">
        <span className="size-1.5 animate-pulse rounded-full bg-mint" />
        <span className="md:hidden">Demo</span>
        <span className="hidden md:inline">Demo · datos ficticios</span>
      </span>
      <span className="hidden pl-1 text-[11px] font-semibold uppercase tracking-wider text-mist/70 lg:inline">Ver como</span>
      <div className="flex rounded-xl bg-white/5 p-0.5">
        {ROLES.map((r) => (
          <button
            key={r.value}
            onClick={() => setRole(r.value)}
            className={cn('relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors', role === r.value ? 'on-mint' : 'text-mist hover:text-white')}
          >
            {role === r.value && <motion.span layoutId="role-pill" className="absolute inset-0 rounded-lg bg-[image:var(--accent-grad)] on-mint" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="relative">{r.label}</span>
          </button>
        ))}
      </div>
      <button
        onClick={() => {
          if (!confirm) {
            setConfirm(true)
            setTimeout(() => setConfirm(false), 2500)
            return
          }
          setConfirm(false)
          reset()
          toast({ title: 'Demo reiniciada', body: 'Volvieron los datos iniciales.' })
        }}
        className={cn('flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors', confirm ? 'bg-warn/15 text-warn' : 'text-mist hover:bg-white/10 hover:text-white')}
        title="Reiniciar demo"
      >
        <RotateCcw className="size-3.5" />
        <span className={cn(confirm ? 'inline' : 'hidden sm:inline')}>{confirm ? 'Confirmar' : 'Reiniciar demo'}</span>
      </button>
    </div>
  )
}

