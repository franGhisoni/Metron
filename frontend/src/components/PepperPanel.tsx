import { useState } from "react";
import {
  useAccounts,
  useConnectIntegration,
  useDeleteIntegration,
  useIntegrations,
  useSyncIntegration,
  useUpdateIntegration,
} from "../hooks/queries";
import type { SpaceIntegration, TransactionGroup } from "../lib/types";

const ERROR_COPY: Record<string, string> = {
  integration_unauthorized: "Pepper rechazó el token. Revisá que sea el mismo valor que METRON_EXPORT_TOKEN.",
  integration_unreachable: "No pudimos conectar con Pepper. Revisá la URL o probá en un rato.",
  integration_not_enabled: "Pepper no tiene la exportación habilitada: falta definir METRON_EXPORT_TOKEN.",
  integration_invalid_url: "La URL tiene que empezar con https://",
  integration_bad_payload: "Pepper respondió algo inesperado. ¿Está desplegada la última versión?",
  integration_exists: "Este espacio ya está conectado a Pepper.",
  integration_account_invalid: "Esa cuenta no pertenece al espacio o es una tarjeta.",
  integration_sync_in_progress: "Ya hay una sincronización en curso.",
  integration_secret_unreadable: "No pudimos leer el token guardado. Volvé a cargarlo.",
};

const describeError = (error: unknown, fallback: string) => {
  const code = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
  return (code && ERROR_COPY[code]) || fallback;
};

const relativeTime = (iso: string) => {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "short" });
};

const inputCls =
  "w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-brand-500";

/** Connects a business space to Pepper: cobros as income, monthly costs as expected expenses. */
export default function PepperPanel({ group }: { group: TransactionGroup }) {
  const integrationsQ = useIntegrations(group.id);
  const integration = integrationsQ.data?.find((item) => item.provider === "pepper") ?? null;

  if (integrationsQ.isLoading) return null;
  return (
    <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/40 p-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-slate-200">Pepper</span>
        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
          {integration ? "conectado" : "integración"}
        </span>
      </div>
      {integration ? <Connected integration={integration} group={group} /> : <ConnectForm group={group} />}
    </div>
  );
}

function ConnectForm({ group }: { group: TransactionGroup }) {
  const connect = useConnectIntegration();
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      await connect.mutateAsync({ groupId: group.id, provider: "pepper", baseUrl: baseUrl.trim(), token: token.trim() });
      setToken("");
    } catch (err) {
      setError(describeError(err, "No pudimos conectar Pepper."));
    }
  };

  return (
    <div className="mt-2 space-y-2">
      <p className="text-xs text-slate-400">
        Trae los cobros de Pepper como ingresos (solo lectura) y los costos mensuales como gastos previstos. Los gastos
        reales y retiros se siguen cargando acá.
      </p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <input
          value={baseUrl}
          onChange={(event) => setBaseUrl(event.target.value)}
          className={inputCls}
          placeholder="https://pepper.tu-dominio.com"
          type="url"
          autoComplete="off"
        />
        <input
          value={token}
          onChange={(event) => setToken(event.target.value)}
          className={inputCls}
          placeholder="Token de exportación"
          type="password"
          autoComplete="off"
        />
        <button
          onClick={() => void submit()}
          disabled={connect.isPending || !baseUrl.trim() || token.trim().length < 24}
          className="rounded-md bg-brand-600 px-3 py-2 text-xs font-medium text-white hover:bg-brand-500 disabled:opacity-50"
        >
          {connect.isPending ? "Conectando..." : "Conectar"}
        </button>
      </div>
      <p className="text-[11px] text-slate-500">
        En Pepper definí la variable METRON_EXPORT_TOKEN (mínimo 24 caracteres) y pegá el mismo valor acá.
      </p>
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

function Connected({ integration, group }: { integration: SpaceIntegration; group: TransactionGroup }) {
  const accountsQ = useAccounts();
  const sync = useSyncIntegration();
  const update = useUpdateIntegration();
  const remove = useDeleteIntegration();
  const [error, setError] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const spaceAccounts = (accountsQ.data ?? []).filter(
    (account) => account.groupId === group.id && account.type !== "credit_card"
  );
  const result = integration.lastResult;
  const busy = sync.isPending || update.isPending || remove.isPending;

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(describeError(err, fallback));
    }
  };

  return (
    <div className="mt-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="text-slate-400">
          {integration.lastError ? (
            <span className="text-rose-300">
              {ERROR_COPY[integration.lastError] ?? "La última sincronización falló."}
            </span>
          ) : integration.lastSyncAt ? (
            <>Sincronizado {relativeTime(integration.lastSyncAt)} · se actualiza cada 30 min</>
          ) : (
            "Todavía no se sincronizó."
          )}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => void run(() => sync.mutateAsync(integration.id), "No pudimos sincronizar.")}
            disabled={busy}
            className="rounded-md border border-slate-700 px-3 py-1.5 text-slate-200 hover:border-brand-500 disabled:opacity-50"
          >
            {sync.isPending ? "Sincronizando..." : "Sincronizar ahora"}
          </button>
          <button
            onClick={() => setConfirmingRemove(true)}
            disabled={busy}
            className="rounded-md px-2 py-1.5 text-slate-500 hover:text-rose-300 disabled:opacity-50"
          >
            Desconectar
          </button>
        </div>
      </div>

      {result && (
        <div className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Cobros acreditados" value={result.payments.paid} />
          <Stat label="Por cobrar" value={result.payments.pending} />
          <Stat label="Costos previstos" value={result.costs.scheduled} />
        </div>
      )}
      {result && (result.skippedCurrency > 0 || result.costs.oneTimeIgnored > 0) && (
        <p className="text-[11px] text-slate-500">
          {result.skippedCurrency > 0 && `${result.skippedCurrency} movimiento(s) en monedas que Metron no maneja. `}
          {result.costs.oneTimeIgnored > 0 &&
            `${result.costs.oneTimeIgnored} costo(s) únicos sin fecha quedan afuera: cargalos cuando los pagues.`}
        </p>
      )}

      {result && result.accounts.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-wide text-slate-500">Cuentas de Pepper → cuentas del espacio</p>
          {result.accounts.map((pepperAccount) => (
            <div key={pepperAccount.pepperId} className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <span className="truncate text-xs text-slate-300">
                {pepperAccount.name} <span className="text-slate-500">· {pepperAccount.currency}</span>
              </span>
              <select
                value={pepperAccount.metronAccountId ?? ""}
                disabled={busy}
                onChange={(event) => {
                  const target = event.target.value;
                  if (!target) return;
                  void run(
                    () => update.mutateAsync({ id: integration.id, accountMap: { [pepperAccount.pepperId]: target } }),
                    "No pudimos cambiar la cuenta."
                  );
                }}
                className={`${inputCls} py-1.5 text-xs`}
              >
                <option value="" disabled>
                  Se crea al primer cobro
                </option>
                {spaceAccounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} ({account.currency})
                  </option>
                ))}
              </select>
            </div>
          ))}
          <p className="text-[11px] text-slate-500">
            Si apuntás una cuenta de Pepper a otra del espacio, sus cobros se mueven y los saldos se recalculan.
          </p>
        </div>
      )}

      <label className="flex items-center gap-2 text-xs text-slate-400">
        Proyectar costos mensuales
        <select
          value={integration.settings.costMonths}
          disabled={busy}
          onChange={(event) =>
            void run(
              () => update.mutateAsync({ id: integration.id, costMonths: Number(event.target.value) }),
              "No pudimos guardar el cambio."
            )
          }
          className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-xs"
        >
          {[1, 2, 3, 6, 12].map((months) => (
            <option key={months} value={months}>
              {months === 1 ? "solo este mes" : `${months} meses`}
            </option>
          ))}
        </select>
      </label>

      {confirmingRemove && (
        <div className="rounded-md border border-rose-900/60 bg-rose-950/30 p-3 text-xs text-slate-300">
          <p>¿Qué hacemos con lo que ya se importó?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              onClick={() =>
                void run(() => remove.mutateAsync({ id: integration.id, purge: false }), "No pudimos desconectar.")
              }
              disabled={busy}
              className="rounded-md border border-slate-700 px-3 py-1.5 hover:border-brand-500"
            >
              Conservar movimientos
            </button>
            <button
              onClick={() =>
                void run(() => remove.mutateAsync({ id: integration.id, purge: true }), "No pudimos desconectar.")
              }
              disabled={busy}
              className="rounded-md border border-rose-800 px-3 py-1.5 text-rose-200 hover:bg-rose-900/40"
            >
              Borrar lo importado
            </button>
            <button onClick={() => setConfirmingRemove(false)} className="px-2 py-1.5 text-slate-500">
              Cancelar
            </button>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Los costos que ya confirmaste como pagados se conservan siempre.
          </p>
        </div>
      )}

      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-slate-900/70 px-2 py-2">
      <div className="text-lg font-semibold text-slate-100">{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-slate-500">{label}</div>
    </div>
  );
}
