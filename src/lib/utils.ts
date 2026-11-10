import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export type Currency = 'USD' | 'ARS'

const nf2 = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const nf0 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

/** USD 12.345,67 */
export function money(v: number, cur: Currency = 'USD', decimals = 2) {
  const n = decimals === 0 ? nf0.format(Math.round(v)) : nf2.format(v)
  return `${cur} ${n}`
}

/** USD 12,3 mil / USD 1,2 M para ejes de gráficos */
export function moneyShort(v: number, cur: Currency = 'USD') {
  const a = Math.abs(v)
  if (a >= 1_000_000) return `${cur} ${(v / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`
  if (a >= 1_000) return `${cur} ${(v / 1_000).toLocaleString('es-AR', { maximumFractionDigits: a < 10_000 ? 1 : 0 })} mil`
  return `${cur} ${nf0.format(v)}`
}

export function pct(v: number, decimals = 2) {
  return `${v.toLocaleString('es-AR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}%`
}

/** ISO yyyy-mm-dd -> dd/mm/yyyy */
export function fdate(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MONTHS_S = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function monthName(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
export function monthShort(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return `${MONTHS_S[m - 1]} ${String(y).slice(2)}`
}

export function parseISO(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
export function toISO(d: Date) {
  return d.toISOString().slice(0, 10)
}
export function addMonths(iso: string, n: number) {
  const d = parseISO(iso)
  const day = d.getUTCDate()
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate()
  r.setUTCDate(Math.min(day, last))
  return toISO(r)
}
export function addDays(iso: string, n: number) {
  const d = parseISO(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return toISO(d)
}
export function daysBetween(a: string, b: string) {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000)
}
/** Fecha de cierre del mes: día 29, o el último día si el mes es más corto. */
export function closeDateOf(year: number, month1: number) {
  const last = new Date(Date.UTC(year, month1, 0)).getUTCDate()
  return `${year}-${String(month1).padStart(2, '0')}-${String(Math.min(29, last)).padStart(2, '0')}`
}
export function round2(v: number) {
  return Math.round(v * 100) / 100
}
export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase()
}
