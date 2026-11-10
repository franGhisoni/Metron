import type { Currency } from './utils'

export type Modality = 'retirar' | 'reinvertir'

export interface Partner {
  id: string
  name: string
  role: string
  bio: string
}

export interface Client {
  id: string
  name: string
  doc: string
  email: string
  phone: string
  since: string
}

export interface ModalityChange {
  from: string
  modality: Modality
}

export interface Contract {
  id: string
  number: string
  clientId: string
  start: string
  months: number
  maturity: string
  currency: Currency
  initialCapital: number
  modality: Modality
  /** historial de modalidad, para reportes */
  modalityHistory: ModalityChange[]
  status: 'activo' | 'finalizado'
  signedAt: string
  signedIp: string
}

export type MovementType = 'deposito' | 'aporte' | 'rendimiento' | 'reinversion' | 'retiro' | 'ajuste'

/**
 * Cada movimiento afecta un "balde": capital o rendimiento disponible.
 * La reinversión mueve el monto del disponible al capital.
 * Los saldos SIEMPRE se calculan sumando movimientos.
 */
export interface Movement {
  id: string
  contractId: string
  clientId: string
  date: string
  type: MovementType
  bucket: 'capital' | 'rendimiento'
  /** con signo según su efecto sobre el balde (retiro negativo) */
  amount: number
  status: 'realizado'
  note?: string
  closeId?: string
  rate?: number
}

export type RequestKind = 'deposito' | 'retiro' | 'modalidad'
export type RequestStatus = 'pendiente' | 'aprobada' | 'realizada' | 'rechazada'

export interface ClientRequest {
  id: string
  clientId: string
  contractId: string
  kind: RequestKind
  amount?: number
  modality?: Modality
  createdAt: string
  status: RequestStatus
  note?: string
  reason?: string
  approvedBy?: string
  approvedAt?: string
  doneBy?: string
  doneAt?: string
  receipt?: string
}

export interface Alta {
  id: string
  name: string
  doc: string
  email: string
  phone: string
  months: number
  currency: Currency
  capital: number
  modality: Modality
  createdAt: string
  signedAt: string
  ip: string
  status: 'pendiente' | 'aprobada' | 'rechazada'
  reason?: string
}

export interface Close {
  id: string
  date: string
  rate: number
  publishedBy: string
  publishedAt: string
}

export interface LogEntry {
  id: string
  at: string
  user: string
  action: string
  detail: string
}

export interface Funds {
  emergencia: number
  emergenciaObjetivo: number
  retiros: number
}

export interface DemoData {
  partners: Partner[]
  clients: Client[]
  contracts: Contract[]
  movements: Movement[]
  requests: ClientRequest[]
  altas: Alta[]
  closes: Close[]
  log: LogEntry[]
  funds: Funds
}
