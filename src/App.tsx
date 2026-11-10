import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { DemoProvider, useDemo } from '@/store/store'
import { ToastProvider } from '@/components/ui'
import { Background, RoleSwitcher } from '@/components/shell/Shell'
import { PublicSite } from '@/views/public/PublicSite'
import { ClientArea } from '@/views/client/ClientArea'
import { PartnerPanel } from '@/views/partner/PartnerPanel'

function Views() {
  const { role, epoch } = useDemo()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [role])
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${role}-${epoch}`}
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 1.01 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10"
      >
        {role === 'visitante' && <PublicSite />}
        {role === 'cliente' && <ClientArea />}
        {role === 'socio' && <PartnerPanel />}
      </motion.div>
    </AnimatePresence>
  )
}

export default function App() {
  return (
    <DemoProvider>
      <ToastProvider>
        <Background />
        <Views />
        <RoleSwitcher />
      </ToastProvider>
    </DemoProvider>
  )
}
