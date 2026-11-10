import type { ClientRequest, Close, Contract, DemoData, Modality, Movement } from './types'
import { addDays, daysBetween, round2 } from './utils'

export interface Balance {
  capital: number
  disponible: number
  rendAcum: number
  retirado: number
  reinvertido: number
  aportado: number
}

/** Saldo de un contrato calculado solo a partir de sus movimientos. */
export function balanceOf(movs: Movement[], contractId: string, upTo?: string): Balance {
  const b: Balance = { capital: 0, disponible: 0, rendAcum: 0, retirado: 0, reinvertido: 0, aportado: 0 }
  for (const m of movs) {
    if (m.contractId !== contractId) continue
    if (upTo && m.date > upTo) continue
    applyMovement(b, m)
  }
  return roundBalance(b)
}

export function applyMovement(b: Balance, m: Movement) {
  switch (m.type) {
    case 'deposito':
    case 'aporte':
      b.capital += m.amount
      b.aportado += m.amount
      break
    case 'rendimiento':
      b.disponible += m.amount
      b.rendAcum += m.amount
      break
    case 'reinversion':
      b.disponible -= m.amount
      b.capital += m.amount
      b.reinvertido += m.amount
      break
    case 'retiro':
      if (m.bucket === 'capital') b.capital += m.amount
      else {
        b.disponible += m.amount
        b.retirado += -m.amount
      }
      break
    case 'ajuste':
      if (m.bucket === 'capital') b.capital += m.amount
      else b.disponible += m.amount
      break
  }
}

function roundBalance(b: Balance): Balance {
  return {
    capital: round2(b.capital),
    disponible: round2(b.disponible),
    rendAcum: round2(b.rendAcum),
    retirado: round2(b.retirado),
    reinvertido: round2(b.reinvertido),
    aportado: round2(b.aportado),
  }
}

export function modalityAt(c: Contract, date: string): Modality {
  let mod = c.modalityHistory[0]?.modality ?? c.modality
  for (const h of c.modalityHistory) if (h.from <= date) mod = h.modality
  return mod
}

export function activeContractOf(data: Pick<DemoData, 'contracts'>, clientId: string) {
  return data.contracts.find((c) => c.clientId === clientId && c.status === 'activo')
}

/** Capital bajo gestión a una fecha (suma del capital de todos los contratos). */
export function aumAt(movs: Movement[], date: string) {
  let total = 0
  for (const m of movs) {
    if (m.date > date) continue
    if (m.type === 'deposito' || m.type === 'aporte' || m.type === 'reinversion') total += m.amount
    else if ((m.type === 'retiro' || m.type === 'ajuste') && m.bucket === 'capital') total += m.amount
  }
  return round2(total)
}

/** Monto ya comprometido en solicitudes de retiro (pendientes o aprobadas). */
export function reservedWithdrawals(reqs: ClientRequest[], contractId: string) {
  return round2(
    reqs
      .filter((r) => r.contractId === contractId && r.kind === 'retiro' && (r.status === 'pendiente' || r.status === 'aprobada'))
      .reduce((s, r) => s + (r.amount ?? 0), 0),
  )
}

export interface Commitments {
  days: 30 | 60 | 90
  aprobados: number
  disponible: number
  vencimientos: number
  total: number
}

/**
 * Compromisos a N días:
 * - retiros ya aprobados que falta realizar
 * - rendimiento disponible de los contratos en modalidad "retirar" (se puede pedir en cualquier momento)
 * - capital + disponible de los contratos que vencen dentro del período
 */
export function commitments(data: DemoData, today: string): Commitments[] {
  const aprobados = round2(data.requests.filter((r) => r.kind === 'retiro' && r.status === 'aprobada').reduce((s, r) => s + (r.amount ?? 0), 0))
  const active = data.contracts.filter((c) => c.status === 'activo')
  const res: Commitments[] = []
  for (const days of [30, 60, 90] as const) {
    const limit = addDays(today, days)
    let disponible = 0
    let vencimientos = 0
    for (const c of active) {
      const b = balanceOf(data.movements, c.id)
      // lo ya aprobado se cuenta aparte, para no sumarlo dos veces
      const approved = data.requests
        .filter((r) => r.contractId === c.id && r.kind === 'retiro' && r.status === 'aprobada')
        .reduce((s, r) => s + (r.amount ?? 0), 0)
      const free = Math.max(0, b.disponible - approved)
      if (c.maturity <= limit) vencimientos += b.capital + free
      else if (c.modality === 'retirar') disponible += free
    }
    disponible = round2(disponible)
    const total = round2(aprobados + disponible + vencimientos)
    res.push({ days, aprobados, disponible, vencimientos: round2(vencimientos), total })
  }
  return res
}

export interface MonthReport {
  close: Close
  prevDate: string | null
  capitalInicio: number
  aportes: number
  rendimiento: number
  rate: number
  reinvertido: number
  retirado: number
  ajustes: number
  capitalFin: number
  disponibleFin: number
  rendAcum: number
  modality: Modality
}

export function monthReport(data: DemoData, contract: Contract, close: Close): MonthReport | null {
  const closes = [...data.closes].sort((a, b) => a.date.localeCompare(b.date))
  const idx = closes.findIndex((c) => c.id === close.id)
  const prev = idx > 0 ? closes[idx - 1] : null
  const rend = data.movements.find((m) => m.contractId === contract.id && m.closeId === close.id && m.type === 'rendimiento')
  if (!rend) return null
  const from = prev?.date ?? '0000-00-00'
  const inPeriod = data.movements.filter((m) => m.contractId === contract.id && m.date > from && m.date <= close.date)
  const before = balanceOf(data.movements, contract.id, from)
  const after = balanceOf(data.movements, contract.id, close.date)
  const sum = (f: (m: Movement) => boolean) => round2(inPeriod.filter(f).reduce((s, m) => s + m.amount, 0))
  return {
    close,
    prevDate: prev?.date ?? null,
    capitalInicio: before.capital,
    aportes: sum((m) => m.type === 'deposito' || m.type === 'aporte'),
    rendimiento: rend.amount,
    rate: rend.rate ?? close.rate,
    reinvertido: sum((m) => m.type === 'reinversion'),
    retirado: -sum((m) => m.type === 'retiro' && m.bucket === 'rendimiento') || 0,
    ajustes: sum((m) => m.type === 'ajuste'),
    capitalFin: after.capital,
    disponibleFin: after.disponible,
    rendAcum: after.rendAcum,
    modality: modalityAt(contract, close.date),
  }
}

export function progressOf(c: Contract, today: string) {
  const total = daysBetween(c.start, c.maturity)
  const done = Math.min(total, Math.max(0, daysBetween(c.start, today)))
  return { pct: total ? (done / total) * 100 : 0, daysLeft: Math.max(0, daysBetween(today, c.maturity)), monthsDone: Math.floor(done / 30.4) }
}
