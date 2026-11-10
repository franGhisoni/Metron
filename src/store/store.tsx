import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { DEMO_TODAY } from '@/config'
import { buildInitialData, CURRENT_PARTNER, DEMO_CLIENT_ID, NEXT_CLOSE } from '@/data/mockData'
import { balanceOf, modalityAt } from '@/lib/ledger'
import type { Alta, ClientRequest, Close, Contract, DemoData, Modality, Movement, RequestKind } from '@/lib/types'
import { addMonths, money, round2 } from '@/lib/utils'

export type Role = 'visitante' | 'cliente' | 'socio'

export interface CloseRow {
  contractId: string
  rate: number
}

interface Store {
  data: DemoData
  role: Role
  setRole: (r: Role) => void
  clientLoggedIn: boolean
  setClientLoggedIn: (v: boolean) => void
  demoClientId: string
  today: string
  /** contador que cambia con cada reinicio, para remontar vistas */
  epoch: number
  reset: () => void
  createRequest: (input: { clientId: string; kind: RequestKind; amount?: number; modality?: Modality; note?: string }) => ClientRequest
  approveRequest: (id: string) => void
  rejectRequest: (id: string, reason: string) => void
  completeRequest: (id: string, receipt: string) => void
  submitAlta: (a: Omit<Alta, 'id' | 'status' | 'createdAt'>) => Alta
  approveAlta: (id: string) => void
  rejectAlta: (id: string, reason: string) => void
  publishClose: (rows: CloseRow[]) => Close
  nextClosePublished: boolean
}

const Ctx = createContext<Store | null>(null)

let seq = 1000
const nid = (p: string) => `${p}${++seq}`
const nowStamp = () => {
  const t = new Date()
  return `${DEMO_TODAY}T${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`
}

export function DemoProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DemoData>(() => buildInitialData())
  const [role, setRole] = useState<Role>('visitante')
  const [clientLoggedIn, setClientLoggedIn] = useState(false)
  const [epoch, setEpoch] = useState(0)
  const dataRef = useRef(data)
  dataRef.current = data

  const withLog = (d: DemoData, action: string, detail: string, user: string = CURRENT_PARTNER.name): DemoData => ({
    ...d,
    log: [{ id: nid('l'), at: nowStamp(), user, action, detail }, ...d.log],
  })

  const clientName = (d: DemoData, id: string) => d.clients.find((c) => c.id === id)?.name ?? id

  const reset = useCallback(() => {
    setData(buildInitialData())
    setClientLoggedIn(false)
    setEpoch((e) => e + 1)
  }, [])

  const createRequest: Store['createRequest'] = useCallback((input) => {
    const contract = dataRef.current.contracts.find((c) => c.clientId === input.clientId && c.status === 'activo')!
    const created: ClientRequest = { id: nid('r'), clientId: input.clientId, contractId: contract.id, kind: input.kind, amount: input.amount, modality: input.modality, note: input.note, createdAt: nowStamp(), status: 'pendiente' }
    setData((d) => {
      const label = input.kind === 'retiro' ? `Retiro de ${money(input.amount ?? 0)}` : input.kind === 'deposito' ? `Depósito de ${money(input.amount ?? 0)}` : `Cambio de modalidad a ${input.modality}`
      return withLog({ ...d, requests: [created, ...d.requests] }, 'Nueva solicitud', `${clientName(d, input.clientId)}: ${label}.`, clientName(d, input.clientId))
    })
    return created
  }, [])

  const approveRequest = useCallback((id: string) => {
    setData((d) => {
      const r = d.requests.find((x) => x.id === id)
      if (!r) return d
      const requests = d.requests.map((x) => (x.id === id ? { ...x, status: 'aprobada' as const, approvedBy: CURRENT_PARTNER.name, approvedAt: nowStamp() } : x))
      return withLog({ ...d, requests }, 'Aprobó una solicitud', `${clientName(d, r.clientId)}: ${kindLabel(r)}.`)
    })
  }, [])

  const rejectRequest = useCallback((id: string, reason: string) => {
    setData((d) => {
      const r = d.requests.find((x) => x.id === id)
      if (!r) return d
      const requests = d.requests.map((x) => (x.id === id ? { ...x, status: 'rechazada' as const, reason } : x))
      return withLog({ ...d, requests }, 'Rechazó una solicitud', `${clientName(d, r.clientId)}: ${kindLabel(r)}. Motivo: ${reason}`)
    })
  }, [])

  /** Recién acá la solicitud impacta en el saldo del cliente. */
  const completeRequest = useCallback((id: string, receipt: string) => {
    setData((d) => {
      const r = d.requests.find((x) => x.id === id)
      if (!r || r.status !== 'aprobada') return d
      const stamp = nowStamp()
      const date = stamp.slice(0, 10)
      let movements = d.movements
      let contracts = d.contracts
      let funds = d.funds
      const hasDeposit = d.movements.some((m) => m.contractId === r.contractId && m.type === 'deposito')
      if (r.kind === 'deposito' && r.amount) {
        const m: Movement = { id: nid('m'), contractId: r.contractId, clientId: r.clientId, date, type: hasDeposit ? 'aporte' : 'deposito', bucket: 'capital', amount: r.amount, status: 'realizado', note: hasDeposit ? 'Aporte adicional' : 'Depósito inicial del contrato' }
        movements = [...movements, m]
      } else if (r.kind === 'retiro' && r.amount) {
        const m: Movement = { id: nid('m'), contractId: r.contractId, clientId: r.clientId, date, type: 'retiro', bucket: 'rendimiento', amount: -r.amount, status: 'realizado', note: 'Retiro de rendimiento' }
        movements = [...movements, m]
        funds = { ...funds, retiros: round2(funds.retiros - r.amount) }
      } else if (r.kind === 'modalidad' && r.modality) {
        contracts = contracts.map((c) => (c.id === r.contractId ? { ...c, modality: r.modality!, modalityHistory: [...c.modalityHistory, { from: date, modality: r.modality! }] } : c))
      }
      const requests = d.requests.map((x) => (x.id === id ? { ...x, status: 'realizada' as const, doneBy: CURRENT_PARTNER.name, doneAt: stamp, receipt } : x))
      return withLog({ ...d, requests, movements, contracts, funds }, 'Marcó una solicitud como realizada', `${clientName(d, r.clientId)}: ${kindLabel(r)}. Comprobante ${receipt}.`)
    })
  }, [])

  const submitAlta: Store['submitAlta'] = useCallback((a) => {
    const alta: Alta = { ...a, id: nid('a'), status: 'pendiente', createdAt: nowStamp() }
    setData((d) => withLog({ ...d, altas: [alta, ...d.altas] }, 'Recibió un alta online', `${a.name} firmó el contrato con código por correo.`, 'Sistema'))
    return alta
  }, [])

  const approveAlta = useCallback((id: string) => {
    setData((d) => {
      const a = d.altas.find((x) => x.id === id)
      if (!a) return d
      const clientId = nid('c')
      const contractId = nid('k')
      const start = DEMO_TODAY
      const contract: Contract = {
        id: contractId,
        number: `MS-2026-${String(1100 + d.contracts.length).padStart(4, '0')}`,
        clientId,
        start,
        months: a.months,
        maturity: addMonths(start, a.months),
        currency: a.currency,
        initialCapital: a.capital,
        modality: a.modality,
        modalityHistory: [{ from: start, modality: a.modality }],
        status: 'activo',
        signedAt: a.signedAt,
        signedIp: a.ip,
      }
      const req: ClientRequest = { id: nid('r'), clientId, contractId, kind: 'deposito', amount: a.capital, createdAt: nowStamp(), status: 'pendiente', note: 'Depósito inicial del contrato' }
      const next: DemoData = {
        ...d,
        altas: d.altas.map((x) => (x.id === id ? { ...x, status: 'aprobada' as const } : x)),
        clients: [...d.clients, { id: clientId, name: a.name, doc: a.doc, email: a.email, phone: a.phone, since: start }],
        contracts: [...d.contracts, contract],
        requests: [req, ...d.requests],
      }
      return withLog(next, 'Aprobó un alta', `${a.name}, contrato ${contract.number} de ${a.months} meses. Queda pendiente el depósito inicial.`)
    })
  }, [])

  const rejectAlta = useCallback((id: string, reason: string) => {
    setData((d) => {
      const a = d.altas.find((x) => x.id === id)
      if (!a) return d
      return withLog({ ...d, altas: d.altas.map((x) => (x.id === id ? { ...x, status: 'rechazada' as const, reason } : x)) }, 'Rechazó un alta', `${a.name}. Motivo: ${reason}`)
    })
  }, [])

  const publishClose: Store['publishClose'] = useCallback((rows) => {
    const close: Close = { id: `cl-${NEXT_CLOSE.month}`, date: NEXT_CLOSE.date, rate: NEXT_CLOSE.rate, publishedBy: CURRENT_PARTNER.name, publishedAt: nowStamp() }
    setData((d) => {
      if (d.closes.some((c) => c.id === close.id)) return d
      const movements = [...d.movements]
      for (const row of rows) {
        const c = d.contracts.find((x) => x.id === row.contractId)
        if (!c) continue
        const b = balanceOf(movements, c.id, close.date)
        const amount = round2((b.capital * row.rate) / 100)
        if (amount <= 0) continue
        movements.push({ id: nid('m'), contractId: c.id, clientId: c.clientId, date: close.date, type: 'rendimiento', bucket: 'rendimiento', amount, status: 'realizado', closeId: close.id, rate: row.rate, note: 'Rendimiento del cierre 29/11' })
        if (modalityAt(c, close.date) === 'reinvertir') {
          const disp = balanceOf(movements, c.id, close.date).disponible
          movements.push({ id: nid('m'), contractId: c.id, clientId: c.clientId, date: close.date, type: 'reinversion', bucket: 'capital', amount: disp, status: 'realizado', closeId: close.id, note: 'Reinversión automática del rendimiento' })
        }
      }
      return withLog({ ...d, movements, closes: [...d.closes, close] }, 'Publicó el cierre', `Cierre del 29/11/2026 con rendimiento del 1,48%. ${rows.length} clientes actualizados.`)
    })
    return close
  }, [])

  const value = useMemo<Store>(
    () => ({
      data,
      role,
      setRole,
      clientLoggedIn,
      setClientLoggedIn,
      demoClientId: DEMO_CLIENT_ID,
      today: DEMO_TODAY,
      epoch,
      reset,
      createRequest,
      approveRequest,
      rejectRequest,
      completeRequest,
      submitAlta,
      approveAlta,
      rejectAlta,
      publishClose,
      nextClosePublished: data.closes.some((c) => c.id === `cl-${NEXT_CLOSE.month}`),
    }),
    [data, role, clientLoggedIn, epoch, reset, createRequest, approveRequest, rejectRequest, completeRequest, submitAlta, approveAlta, rejectAlta, publishClose],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useDemo() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useDemo fuera de DemoProvider')
  return v
}

export function kindLabel(r: Pick<ClientRequest, 'kind' | 'amount' | 'modality'>) {
  if (r.kind === 'retiro') return `retiro de rendimiento por ${money(r.amount ?? 0)}`
  if (r.kind === 'deposito') return `depósito por ${money(r.amount ?? 0)}`
  return `cambio de modalidad a "${r.modality === 'reinvertir' ? 'Reinvertir' : 'Retirar'}"`
}
