/**
 * Datos de ejemplo de la demo. Todo es ficticio.
 * Los saldos no se cargan a mano: se generan movimientos (depósitos, rendimientos, reinversiones, retiros)
 * y la app calcula los saldos sumándolos, igual que en el producto final.
 */
import { DEMO_TODAY } from '@/config'
import { balanceOf, commitments } from '@/lib/ledger'
import type { Alta, Client, ClientRequest, Close, Contract, DemoData, LogEntry, Modality, Movement, Partner } from '@/lib/types'
import { addDays, addMonths, closeDateOf, round2 } from '@/lib/utils'

export const PARTNERS: Partner[] = [
  { id: 'p1', name: 'Federico Alonso', role: 'Socio fundador · Estrategia', bio: 'Más de 18 años en gestión de carteras. Define la estrategia del grupo y preside el comité mensual.' },
  { id: 'p2', name: 'Mariana Castelli', role: 'Socia · Riesgo y fondos', bio: 'Controla la exposición de cada posición y la salud de los fondos de emergencia y de retiros.' },
  { id: 'p3', name: 'Gonzalo Ibarra', role: 'Socio · Relación con clientes', bio: 'Acompaña a cada cliente desde la firma hasta el vencimiento del contrato.' },
  { id: 'p4', name: 'Paula Domínguez', role: 'Socia · Operaciones y cierre', bio: 'Coordina el cierre de cada 29 y la ejecución de depósitos y retiros.' },
  { id: 'p5', name: 'Ezequiel Vidal', role: 'Socio · Contratos y cumplimiento', bio: 'Redacta y revisa los contratos y vela por el cumplimiento de cada condición.' },
]

/** Usuario con el que se opera el panel de socios en la demo. */
export const CURRENT_PARTNER = PARTNERS[3]

/** Rendimiento mensual del grupo (en %), por mes de cierre. */
export const MONTHLY_RATES: Record<string, number> = {
  '2024-09': 1.38, '2024-10': 1.52, '2024-11': 1.21, '2024-12': 0.97,
  '2025-01': 1.63, '2025-02': 1.29, '2025-03': 1.44, '2025-04': 1.08,
  '2025-05': 1.71, '2025-06': 1.35, '2025-07': 0.88, '2025-08': 1.57,
  '2025-09': 1.42, '2025-10': 1.65, '2025-11': 1.18, '2025-12': 0.92,
  '2026-01': 1.74, '2026-02': 1.31, '2026-03': 0.84, '2026-04': 1.56,
  '2026-05': 2.08, '2026-06': 1.47, '2026-07': 1.12, '2026-08': 1.89,
  '2026-09': 1.36, '2026-10': 1.71,
}
/** Tasa que trae la planilla del 29 de noviembre que se sube en la demo. */
export const NEXT_CLOSE = { month: '2026-11', date: '2026-11-29', rate: 1.48 }

interface ContractSeed {
  start: string
  months: number
  capital: number
  modality: Modality
  /** cambio de modalidad a partir de una fecha */
  switchTo?: { from: string; modality: Modality }
  /** aportes adicionales */
  aportes?: { date: string; amount: number }[]
  /** cada cuántos cierres retira el rendimiento (modalidad retirar) */
  withdrawEvery?: number
  /** no retira después de esta fecha (así queda disponible acumulado) */
  withdrawUntil?: string
}

interface ClientSeed {
  name: string
  doc: string
  phone: string
  contracts: ContractSeed[]
}

const CLIENT_SEEDS: ClientSeed[] = [
  { name: 'Sofía Medina', doc: '27-30458112-4', phone: '+54 9 11 5821-3307', contracts: [{ start: '2025-09-20', months: 15, capital: 62000, modality: 'retirar', withdrawEvery: 2, withdrawUntil: '2026-09-15' }] },
  { name: 'Mariano Quiroga', doc: '20-28761934-1', phone: '+54 9 11 6402-1189', contracts: [{ start: '2025-11-12', months: 13, capital: 38500, modality: 'reinvertir' }] },
  {
    name: 'Carolina Sosa', doc: '27-31209876-5', phone: '+54 9 351 742-5510',
    contracts: [
      { start: '2024-09-02', months: 13, capital: 70000, modality: 'retirar', withdrawEvery: 1 },
      { start: '2025-10-03', months: 15, capital: 85000, modality: 'retirar', withdrawEvery: 1, withdrawUntil: '2026-09-10' },
    ],
  },
  {
    name: 'Diego Fernández', doc: '20-25433871-9', phone: '+54 9 11 4977-6620',
    contracts: [
      { start: '2024-10-01', months: 13, capital: 95000, modality: 'reinvertir' },
      { start: '2025-11-06', months: 15, capital: 120000, modality: 'reinvertir', aportes: [{ date: '2026-03-16', amount: 15000 }] },
    ],
  },
  { name: 'Lucía Ferreyra', doc: '27-33580214-2', phone: '+54 9 11 3355-0921', contracts: [{ start: '2025-12-10', months: 15, capital: 54000, modality: 'reinvertir' }] },
  {
    name: 'Valentina Ríos', doc: '27-34112907-8', phone: '+54 9 11 5560-4418',
    contracts: [
      {
        start: '2026-01-08', months: 15, capital: 45000, modality: 'reinvertir',
        switchTo: { from: '2026-05-30', modality: 'retirar' },
        aportes: [{ date: '2026-04-14', amount: 10000 }],
        withdrawEvery: 2, withdrawUntil: '2026-10-10',
      },
    ],
  },
  {
    name: 'Martín Acosta', doc: '20-29874401-3', phone: '+54 9 261 455-7781',
    contracts: [
      { start: '2025-01-03', months: 13, capital: 60000, modality: 'retirar', withdrawEvery: 3 },
      { start: '2026-02-04', months: 13, capital: 72000, modality: 'retirar', withdrawEvery: 3, withdrawUntil: '2026-08-10' },
    ],
  },
  { name: 'Julián Benítez', doc: '20-36541278-6', phone: '+54 9 11 2290-6614', contracts: [{ start: '2026-03-09', months: 14, capital: 18000, modality: 'retirar', withdrawEvery: 2, withdrawUntil: '2026-10-10' }] },
  { name: 'Camila Godoy', doc: '27-32098754-1', phone: '+54 9 341 610-2290', contracts: [{ start: '2026-04-02', months: 15, capital: 95000, modality: 'reinvertir', aportes: [{ date: '2026-07-20', amount: 20000 }] }] },
  { name: 'Nicolás Paredes', doc: '20-37755120-4', phone: '+54 9 11 6018-4432', contracts: [{ start: '2026-05-07', months: 13, capital: 27500, modality: 'retirar', withdrawEvery: 1, withdrawUntil: '2026-10-10' }] },
  {
    name: 'Agustina Romero', doc: '27-35660418-9', phone: '+54 9 11 4123-8870',
    contracts: [
      { start: '2025-04-05', months: 14, capital: 48000, modality: 'reinvertir' },
      { start: '2026-06-05', months: 14, capital: 60000, modality: 'reinvertir' },
    ],
  },
  {
    name: 'Bruno Castillo', doc: '20-38901276-0', phone: '+54 9 223 588-1043',
    contracts: [
      { start: '2025-06-02', months: 13, capital: 7000, modality: 'retirar', withdrawEvery: 3 },
      { start: '2026-07-03', months: 15, capital: 8500, modality: 'retirar', withdrawEvery: 2, withdrawUntil: '2026-10-10' },
    ],
  },
  { name: 'Florencia Luna', doc: '27-30871455-7', phone: '+54 9 11 3998-2716', contracts: [{ start: '2026-09-04', months: 13, capital: 110000, modality: 'reinvertir' }] },
  { name: 'Ignacio Vera', doc: '20-40012398-2', phone: '+54 9 11 2765-0193', contracts: [{ start: '2026-10-26', months: 14, capital: 5000, modality: 'retirar' }] },
]

/** Clienta con la que se entra al portal en la demo. */
export const DEMO_CLIENT_ID = 'c06'

const IPS = ['190.18.44.201', '181.47.112.9', '200.55.71.138', '186.22.9.240', '190.210.33.17', '181.92.140.66']

function slug(name: string) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]+/g, '.')
}

export function buildInitialData(): DemoData {
  const clients: Client[] = []
  const contracts: Contract[] = []
  const movements: Movement[] = []
  const requests: ClientRequest[] = []
  let mid = 0
  let rid = 0
  const mov = (m: Omit<Movement, 'id' | 'status'>) => movements.push({ ...m, amount: round2(m.amount), id: `m${String(++mid).padStart(4, '0')}`, status: 'realizado' })

  // Cierres publicados: el 29 de cada mes hasta octubre 2026
  const closes: Close[] = Object.entries(MONTHLY_RATES).map(([ym, rate], i) => {
    const [y, m] = ym.split('-').map(Number)
    const date = closeDateOf(y, m)
    return { id: `cl-${ym}`, date, rate, publishedBy: PARTNERS[i % 2 === 0 ? 3 : 1].name, publishedAt: `${date}T19:${String(10 + (i % 40)).padStart(2, '0')}:00` }
  })

  let contractSeq = 1040
  CLIENT_SEEDS.forEach((cs, ci) => {
    const clientId = `c${String(ci + 1).padStart(2, '0')}`
    clients.push({ id: clientId, name: cs.name, doc: cs.doc, email: `${slug(cs.name)}@correo.com.ar`, phone: cs.phone, since: cs.contracts[0].start })

    cs.contracts.forEach((seed, k) => {
      const maturity = addMonths(seed.start, seed.months)
      const contractId = `k${clientId}-${k + 1}`
      const isPast = maturity <= DEMO_TODAY
      const history = [{ from: seed.start, modality: seed.modality }]
      if (seed.switchTo) history.push(seed.switchTo)
      const contract: Contract = {
        id: contractId,
        number: `MS-${seed.start.slice(0, 4)}-${String(++contractSeq).padStart(4, '0')}`,
        clientId,
        start: seed.start,
        months: seed.months,
        maturity,
        currency: 'USD',
        initialCapital: seed.capital,
        modality: seed.switchTo?.modality ?? seed.modality,
        modalityHistory: history,
        status: isPast ? 'finalizado' : 'activo',
        signedAt: `${addDays(seed.start, -3)}T${String(10 + (ci % 8)).padStart(2, '0')}:${String(12 + ci * 3).padStart(2, '0')}:00`,
        signedIp: IPS[ci % IPS.length],
      }
      contracts.push(contract)

      mov({ contractId, clientId, date: seed.start, type: 'deposito', bucket: 'capital', amount: seed.capital, note: 'Depósito inicial del contrato' })
      for (const a of seed.aportes ?? []) mov({ contractId, clientId, date: a.date, type: 'aporte', bucket: 'capital', amount: a.amount, note: 'Aporte adicional' })
      // ordenamos para que el cálculo del capital a cada cierre sea correcto
      movements.sort((a, b) => a.date.localeCompare(b.date))

      let closesSinceWithdraw = 0
      for (const cl of closes) {
        if (cl.date <= seed.start || cl.date > maturity) continue
        const capital = balanceOf(movements, contractId, cl.date).capital
        // primer mes prorrateado por días
        const startsSameMonth = cl.date.slice(0, 7) === seed.start.slice(0, 7)
        const factor = startsSameMonth ? Math.max(0, Number(cl.date.slice(8)) - Number(seed.start.slice(8))) / 30 : 1
        const rate = round2(cl.rate * factor)
        const amount = round2((capital * cl.rate * factor) / 100)
        if (amount <= 0) continue
        mov({ contractId, clientId, date: cl.date, type: 'rendimiento', bucket: 'rendimiento', amount, closeId: cl.id, rate, note: `Rendimiento del cierre ${cl.date.slice(8)}/${cl.date.slice(5, 7)}` })
        const modality = history.reduce<Modality>((acc, h) => (h.from <= cl.date ? h.modality : acc), seed.modality)
        if (modality === 'reinvertir') {
          const disp = balanceOf(movements, contractId, cl.date).disponible
          mov({ contractId, clientId, date: cl.date, type: 'reinversion', bucket: 'capital', amount: disp, closeId: cl.id, note: 'Reinversión automática del rendimiento' })
        } else if (seed.withdrawEvery) {
          closesSinceWithdraw++
          const wDate = addDays(cl.date, 6)
          if (closesSinceWithdraw >= seed.withdrawEvery && (!seed.withdrawUntil || wDate <= seed.withdrawUntil) && wDate < maturity) {
            const disp = balanceOf(movements, contractId, cl.date).disponible
            if (disp > 0) {
              mov({ contractId, clientId, date: wDate, type: 'retiro', bucket: 'rendimiento', amount: -disp, note: 'Retiro de rendimiento' })
              const approvedBy = PARTNERS[(rid + 1) % 5].name
              requests.push({
                id: `r${String(++rid).padStart(3, '0')}`, clientId, contractId, kind: 'retiro', amount: round2(disp),
                createdAt: `${addDays(cl.date, 2)}T10:15:00`, status: 'realizada',
                approvedBy, approvedAt: `${addDays(cl.date, 4)}T12:00:00`,
                doneBy: CURRENT_PARTNER.name, doneAt: `${wDate}T16:30:00`, receipt: `comprobante-${wDate.replaceAll('-', '')}-${rid}.pdf`,
              })
              closesSinceWithdraw = 0
            }
          }
        }
      }

      if (isPast) {
        // vencimiento: se devuelve el capital y el rendimiento que quedaba disponible
        const b = balanceOf(movements, contractId)
        if (b.disponible > 0) mov({ contractId, clientId, date: maturity, type: 'retiro', bucket: 'rendimiento', amount: -b.disponible, note: 'Rendimiento disponible al vencimiento' })
        mov({ contractId, clientId, date: maturity, type: 'retiro', bucket: 'capital', amount: -b.capital, note: 'Devolución del capital al vencimiento' })
      }
      movements.sort((a, b) => a.date.localeCompare(b.date))
    })
  })

  // Una corrección: se muestra como ajuste con motivo, nunca se edita el saldo
  mov({ contractId: 'kc10-1', clientId: 'c10', date: '2026-08-02', type: 'ajuste', bucket: 'rendimiento', amount: -12.4, note: 'Ajuste: corrección de redondeo del cierre de julio' })
  movements.sort((a, b) => a.date.localeCompare(b.date))

  // Cambio de modalidad realizado de Valentina
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c06', contractId: 'kc06-1', kind: 'modalidad', modality: 'retirar', createdAt: '2026-05-26T09:40:00', status: 'realizada', approvedBy: PARTNERS[2].name, approvedAt: '2026-05-27T11:00:00', doneBy: CURRENT_PARTNER.name, doneAt: '2026-05-30T10:00:00' })
  // Rechazadas con motivo
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c06', contractId: 'kc06-1', kind: 'retiro', amount: 3000, createdAt: '2026-09-02T18:22:00', status: 'rechazada', reason: 'El monto superaba el rendimiento disponible a esa fecha. Podés pedir hasta lo disponible.' })
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c12', contractId: 'kc12-2', kind: 'deposito', amount: 2500, createdAt: '2026-10-14T13:05:00', status: 'rechazada', reason: 'La transferencia llegó desde una cuenta que no está a nombre del titular.' })
  // Aprobada, falta realizar (cuenta en los compromisos)
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c03', contractId: 'kc03-2', kind: 'retiro', amount: 1800, createdAt: '2026-11-24T11:30:00', status: 'aprobada', approvedBy: PARTNERS[1].name, approvedAt: '2026-11-25T09:12:00' })
  // 3 pendientes
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c07', contractId: 'kc07-2', kind: 'retiro', amount: 2350, createdAt: '2026-11-26T16:48:00', status: 'pendiente' })
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c05', contractId: 'kc05-1', kind: 'deposito', amount: 15000, createdAt: '2026-11-27T10:02:00', status: 'pendiente', note: 'Aporte adicional al contrato' })
  requests.push({ id: `r${String(++rid).padStart(3, '0')}`, clientId: 'c08', contractId: 'kc08-1', kind: 'modalidad', modality: 'reinvertir', createdAt: '2026-11-28T08:31:00', status: 'pendiente' })

  const altas: Alta[] = [
    { id: 'a001', name: 'Tomás Herrera', doc: '20-39448127-5', email: 'tomas.herrera@correo.com.ar', phone: '+54 9 11 6677-1290', months: 14, currency: 'USD', capital: 30000, modality: 'reinvertir', createdAt: '2026-11-27T21:14:00', signedAt: '2026-11-27T21:19:00', ip: '181.31.207.54', status: 'pendiente' },
  ]

  const log: LogEntry[] = [
    { id: 'l01', at: '2026-10-29T19:42:00', user: CURRENT_PARTNER.name, action: 'Publicó el cierre', detail: 'Cierre del 29/10/2026 con rendimiento del 1,71%. 14 clientes actualizados.' },
    { id: 'l02', at: '2026-10-30T10:05:00', user: PARTNERS[1].name, action: 'Actualizó el fondo de emergencia', detail: 'Ajuste trimestral del objetivo a USD 75.000,00.' },
    { id: 'l03', at: '2026-11-02T12:20:00', user: PARTNERS[0].name, action: 'Aprobó un alta', detail: 'Ignacio Vera, contrato de 14 meses.' },
    { id: 'l04', at: '2026-11-04T16:30:00', user: CURRENT_PARTNER.name, action: 'Marcó un retiro como realizado', detail: 'Sofía Medina, comprobante adjunto.' },
    { id: 'l05', at: '2026-11-12T09:48:00', user: PARTNERS[4].name, action: 'Revisó un contrato', detail: 'Mariano Quiroga, vencimiento el 12/12/2026. Se envió aviso de renovación.' },
    { id: 'l06', at: '2026-11-18T17:03:00', user: PARTNERS[2].name, action: 'Registró una nota', detail: 'Sofía Medina confirmó que no renueva. Se reserva la devolución del capital.' },
    { id: 'l07', at: '2026-11-25T09:12:00', user: PARTNERS[1].name, action: 'Aprobó un retiro', detail: 'Carolina Sosa, USD 1.800,00.' },
    { id: 'l08', at: '2026-11-27T21:19:00', user: 'Sistema', action: 'Recibió un alta online', detail: 'Tomás Herrera firmó el contrato con código por correo.' },
    { id: 'l09', at: '2026-11-29T08:30:00', user: PARTNERS[0].name, action: 'Ingresó al panel', detail: 'Verificación en dos pasos correcta.' },
  ].reverse()

  const data: DemoData = {
    partners: PARTNERS,
    clients,
    contracts,
    movements,
    requests,
    altas,
    closes,
    log,
    funds: { emergencia: 48500, emergenciaObjetivo: 75000, retiros: 0 },
  }
  // El fondo para retiros queda un poco por debajo de los compromisos a 90 días, para que se vea la alerta.
  const c90 = commitments(data, DEMO_TODAY)[2].total
  data.funds.retiros = Math.round((c90 * 0.91) / 500) * 500
  return data
}
