import { useMemo } from 'react'
import { useDemo } from '@/store/store'
import { activeContractOf, balanceOf, monthReport, progressOf, reservedWithdrawals } from '@/lib/ledger'
import { monthShort, round2 } from '@/lib/utils'

/** Todo lo que ve un cliente se filtra por su id: nunca ve datos de otros clientes. */
export function useClientData(clientId: string) {
  const { data, today } = useDemo()
  return useMemo(() => {
    const client = data.clients.find((c) => c.id === clientId)!
    const contract = activeContractOf(data, clientId)!
    const contracts = data.contracts.filter((c) => c.clientId === clientId)
    const movements = data.movements.filter((m) => m.clientId === clientId && m.contractId === contract.id).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    const balance = balanceOf(data.movements, contract.id)
    const reserved = reservedWithdrawals(data.requests, contract.id)
    const available = round2(Math.max(0, balance.disponible - reserved))
    const requests = data.requests.filter((r) => r.clientId === clientId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const closes = [...data.closes].filter((c) => c.date > contract.start).sort((a, b) => a.date.localeCompare(b.date))
    const reports = closes.map((cl) => monthReport(data, contract, cl)).filter((r): r is NonNullable<typeof r> => !!r)
    const last = reports[reports.length - 1]
    const series = reports.map((r) => ({
      label: monthShort(r.close.date),
      capital: r.capitalFin,
      rendimiento: r.rendimiento,
      retirado: r.retirado,
      reinvertido: r.reinvertido,
      rate: r.rate,
    }))
    const progress = progressOf(contract, today)
    return { client, contract, contracts, movements, balance, reserved, available, requests, reports, last, series, progress }
  }, [data, clientId, today])
}
