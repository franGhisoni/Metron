import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { DemoProvider, useDemo } from '@/store/store'
import { ToastProvider } from '@/components/ui'
import { Background, RoleSwitcher } from '@/components/shell/Shell'
import { Curtain } from '@/components/shell/Curtain'
import { PublicSite } from '@/views/public/PublicSite'
import { ClientArea } from '@/views/client/ClientArea'
import { PartnerPanel } from '@/views/partner/PartnerPanel'

function Views() {
  const { role, epoch } = useDemo()
  useEffect(() => {
    const t = setTimeout(() => window.scrollTo({ top: 0 }), 450)
    return () => clearTimeout(t)
  }, [role])
  return (
    <>
    <Curtain role={role} />
    <AnimatePresence mode="wait">
      <motion.div
        key={`${role}-${epoch}`}
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0, transition: { duration: 0.9, delay: 0.1, ease: [0.16, 1, 0.3, 1] } }}
        exit={{ opacity: 0, transition: { duration: 0.01, delay: 0.42 } }}
        className="relative z-10"
      >
        {role === 'visitante' && <PublicSite />}
        {role === 'cliente' && <ClientArea />}
        {role === 'socio' && <PartnerPanel />}
      </motion.div>
    </AnimatePresence>
    </>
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
