import { zodResolver } from "@hookform/resolvers/zod";
import { ModalBackdrop } from "../components/ui/Modal";
import { CountUp } from "../components/ui/motion";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import Decimal from "decimal.js";
import {
  useAccounts,
  useCreateAccount,
  useCreditCardStatus,
  useDeleteAccount,
  useUpdateAccount,
  usePayCreditCard,
  useRates,
} from "../hooks/queries";
import { useActiveSpace } from "../lib/space";
import { convertStoredAmount, useCurrencyStore } from "../lib/currency";
import { dateInputToIso, fmtDate, fmtMoney, localDateInputValue } from "../lib/money";
import type { Account } from "../lib/types";

const ACCOUNT_TYPES = [
  "checking",
  "savings",
  "cash",
  "credit_card",
  "investment",
  "crypto_wallet",
  "other",
] as const;

const ACCOUNT_TYPE_META: Record<(typeof ACCOUNT_TYPES)[number], { label: string; icon: string; tint: string }> = {
  checking: { label: "Cuenta corriente", icon: "🏦", tint: "#3dd3b0" },
  savings: { label: "Caja de ahorro", icon: "🐷", tint: "#6ee5c6" },
  cash: { label: "Efectivo", icon: "💵", tint: "#a3e635" },
  credit_card: { label: "Tarjeta de crédito", icon: "💳", tint: "#ff8a65" },
  investment: { label: "Inversión", icon: "📈", tint: "#9b8cff" },
  crypto_wallet: { label: "Billetera cripto", icon: "🪙", tint: "#fbbf24" },
  other: { label: "Otra", icon: "◆", tint: "#9aa4b7" },
};

const FormSchema = z
  .object({
    name: z.string().min(1),
    type: z.enum(ACCOUNT_TYPES),
    currency: z.enum(["ARS", "USD"]),
    balance: z.string().regex(/^-?\d+(\.\d+)?$/, "inválido").default("0"),
    closingDay: z.coerce.number().int().min(1).max(31).optional(),
    dueDay: z.coerce.number().int().min(1).max(31).optional(),
    dueMonthOffset: z.coerce.number().int().min(0).max(1).optional(),
    creditLimit: z.string().regex(/^\d+(\.\d+)?$/, "inválido").optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "credit_card") {
      if (!data.closingDay)
        ctx.addIssue({ code: "custom", path: ["closingDay"], message: "requerido" });
      if (!data.dueDay)
        ctx.addIssue({
          code: "custom",
          path: ["dueDay"],
          message: "requerido",
        });
      if (data.dueMonthOffset === undefined)
        ctx.addIssue({ code: "custom", path: ["dueMonthOffset"], message: "requerido" });
      if (data.dueMonthOffset === 0 && data.dueDay !== undefined &&
          data.closingDay !== undefined && data.dueDay <= data.closingDay)
        ctx.addIssue({ code: "custom", path: ["dueDay"], message: "El vencimiento debe ser posterior al cierre" });
      if (!data.creditLimit)
        ctx.addIssue({ code: "custom", path: ["creditLimit"], message: "requerido" });
    }
  });
type FormIn = z.infer<typeof FormSchema>;

export default function AccountsPage() {
  const accountsQ = useAccounts();
  const { space, spaceId, canManage } = useActiveSpace();
  // Personal scope lists own accounts; a space lists its shared accounts.
  const accounts = (accountsQ.data ?? []).filter((account) =>
    spaceId ? account.groupId === spaceId : account.groupId === null
  );
  // Card payments can come from any account you can write on in this scope.
  const paymentSources = (accountsQ.data ?? []).filter(
    (account) => account.canWrite && (account.groupId === null || account.groupId === spaceId)
  );
  const ratesQ = useRates();
  const createAcc = useCreateAccount();
  const updateAcc = useUpdateAccount();
  const delAcc = useDeleteAccount();
  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { displayCurrency } = useCurrencyStore();

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormIn>({
    resolver: zodResolver(FormSchema),
    defaultValues: { type: "checking", currency: "ARS", balance: "0", dueMonthOffset: 1 },
  });
  const type = watch("type");

  const onSubmit = async (data: FormIn) => {
    try {
      const cardFields = data.type === "credit_card"
        ? { closingDay: data.closingDay, dueDay: data.dueDay, dueMonthOffset: data.dueMonthOffset, creditLimit: data.creditLimit }
        : {};
      if (editingAccount) {
        await updateAcc.mutateAsync({ id: editingAccount.id, name: data.name, ...cardFields });
      } else {
        await createAcc.mutateAsync({ name: data.name, type: data.type, currency: data.currency, balance: data.balance, groupId: spaceId, ...cardFields });
      }
      reset();
      setEditingAccount(null);
      setShowForm(false);
      setError(null);
    } catch (cause) {
      setError(getErrorMessage(cause, "No pudimos guardar la cuenta."));
    }
  };

  const startEdit = (account: Account) => {
    reset({ name: account.name, type: account.type, currency: account.currency, balance: account.balance,
      closingDay: account.closingDay ?? undefined, dueDay: account.dueDay ?? undefined,
      dueMonthOffset: account.dueMonthOffset ?? 1,
      creditLimit: account.creditLimit ?? undefined });
    setEditingAccount(account);
    setShowForm(true);
    setError(null);
  };

  const deleteAccount = async (account: Account) => {
    if (!window.confirm(`¿Eliminar la cuenta ${account.name}? Esta acción no se puede deshacer.`)) return;
    try {
      await delAcc.mutateAsync(account.id);
      setError(null);
    } catch (cause) {
      setError(getErrorMessage(cause, "No pudimos eliminar la cuenta. Si tiene movimientos, primero hay que resolverlos."));
    }
  };

  return (
    <div className="stagger space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Cuentas</h1>
          <p className="mt-1 text-sm text-slate-400">
            {space
              ? `Cuentas compartidas de ${space.name}. ${canManage ? "Las que crees acá las ven todos sus miembros." : "Solo los admins pueden crearlas o editarlas."}`
              : "Tus cuentas personales. Nadie más las ve, salvo los movimientos que etiquetes en un espacio."}
          </p>
        </div>
        {canManage && <button
          onClick={() => { setShowForm(!showForm); setEditingAccount(null); reset(); setError(null); }}
          className="btn-soft rounded-xl px-3 py-1.5 text-sm text-slate-200"
        >
          {showForm ? "Cancelar" : space ? "+ Cuenta compartida" : "+ Nueva"}
        </button>}
      </div>

      {error && <div role="alert" className="rounded-md border border-rose-800 bg-rose-950/40 p-3 text-sm text-rose-300">{error}</div>}
      {accountsQ.isError && <p role="alert" className="text-sm text-rose-300">No pudimos cargar las cuentas. <button className="underline" onClick={() => void accountsQ.refetch()}>Reintentar</button></p>}
      {accountsQ.data && accounts.length > 0 && <section className="card p-4">
        <h2 className="text-sm font-semibold">Dinero disponible para el día a día</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{(["ARS", "USD"] as const).map((currency) => {
          const liquid = accounts.filter((account) => account.currency === currency && ["cash", "checking", "savings"].includes(account.type))
            .reduce((sum, account) => sum.plus(account.balance), new Decimal(0));
          return <div key={currency}><p className="text-xs text-slate-400">Saldo líquido en {currency}</p><p className={`mt-1 text-xl font-semibold ${liquid.lt(0) ? "text-rose-300" : ""}`}>{fmtMoney(liquid, currency)}</p></div>;
        })}</div>
        <p className="mt-3 text-xs text-slate-500">Suma efectivo, cuentas corrientes y cajas de ahorro en su moneda original. Excluye inversiones, cripto y límite de tarjetas; no descuenta pagos pendientes.</p>
      </section>}

      {showForm && (
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="card grid gap-3 p-4 sm:grid-cols-3"
        >
          <Field label="Nombre" error={errors.name?.message}>
            <input {...register("name")} className={inputCls} />
          </Field>
          <Field label="Tipo">
            <select {...register("type")} className={inputCls} disabled={!!editingAccount}>
              {ACCOUNT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ACCOUNT_TYPE_META[t].label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Moneda">
            <select {...register("currency")} className={inputCls} disabled={!!editingAccount}>
              <option>ARS</option>
              <option>USD</option>
            </select>
          </Field>
          <Field label="Saldo inicial" error={errors.balance?.message}>
            <input {...register("balance")} className={inputCls} placeholder="0" disabled={!!editingAccount} />
          </Field>
          {type === "credit_card" && (
            <>
              <Field label="Día de cierre (1-31)" error={errors.closingDay?.message}>
                <input type="number" {...register("closingDay")} className={inputCls} />
              </Field>
              <Field label="Día de vencimiento (1-31)" error={errors.dueDay?.message}>
                <input
                  type="number"
                  {...register("dueDay")}
                  className={inputCls}
                />
              </Field>
              <Field label="Vence en" error={errors.dueMonthOffset?.message}>
                <select {...register("dueMonthOffset", { valueAsNumber: true })} className={inputCls}>
                  <option value={0}>El mismo mes del cierre</option>
                  <option value={1}>El mes siguiente</option>
                </select>
              </Field>
              <p className="sm:col-span-3 text-xs text-slate-400">Se repetirá todos los meses. Si el mes es más corto, se usará su último día; si eso hace coincidir cierre y vencimiento, vencerá al día siguiente. El banco puede mover fechas por feriados; verificá el resumen cuando eso ocurra.</p>
              <Field label="Límite de crédito" error={errors.creditLimit?.message}>
                <input {...register("creditLimit")} className={inputCls} />
              </Field>
            </>
          )}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={createAcc.isPending || updateAcc.isPending}
              className="btn-primary rounded-xl px-3 py-2 font-medium disabled:opacity-50"
            >
              {createAcc.isPending || updateAcc.isPending ? "Guardando…" : editingAccount ? "Guardar cambios" : "Crear cuenta"}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts.map((a) => (
          <AccountCard
            key={a.id}
            account={a}
            allAccounts={paymentSources}
            blueRate={ratesQ.data?.rates.blue ?? null}
            displayCurrency={displayCurrency}
            onEdit={a.canManage ? () => startEdit(a) : undefined}
            onDelete={a.canManage ? () => void deleteAccount(a) : undefined}
          />
        ))}
        {accountsQ.data && accounts.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-slate-500">
            {space
              ? `${space.name} todavía no tiene cuentas compartidas. Los gastos que paguen de su bolsillo se cargan desde sus cuentas personales etiquetados en el espacio.`
              : "Aún no agregaste cuentas."}
          </div>
        )}
      </div>
    </div>
  );
}

const AccountCard = ({
  account,
  allAccounts,
  blueRate,
  displayCurrency,
  onEdit,
  onDelete,
}: {
  account: Account;
  allAccounts: Account[];
  blueRate: string | null;
  displayCurrency: "ARS" | "USD";
  onEdit?: () => void;
  onDelete?: () => void;
}) => {
  const ccQ = useCreditCardStatus(account.type === "credit_card" ? account.id : null);
  const [payOpen, setPayOpen] = useState(false);
  const canConvert = !!blueRate;
  const displayBalance =
    canConvert && blueRate
      ? convertStoredAmount(account.balance, account.currency, displayCurrency, blueRate)
      : account.balance;
  const showingConverted = displayCurrency !== account.currency && canConvert;
  const typeMeta = ACCOUNT_TYPE_META[account.type as (typeof ACCOUNT_TYPES)[number]] ?? ACCOUNT_TYPE_META.other;
  return (
    <div className="card relative overflow-hidden p-4 transition-transform duration-300 hover:-translate-y-0.5">
      <span
        className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-20 blur-2xl"
        style={{ backgroundColor: typeMeta.tint }}
      />
      <div className="relative flex items-start justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-lg shadow-[inset_2px_2px_5px_rgba(0,0,0,0.6),inset_-2px_-2px_5px_rgba(255,255,255,0.03)]">
            {typeMeta.icon}
          </span>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold text-slate-50">{account.name}</div>
            <div className="text-xs text-slate-500">
              {typeMeta.label} · {account.currency}
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          {onEdit && <button onClick={onEdit} className="text-xs text-slate-300 hover:text-white">Editar</button>}
          {onDelete && <button onClick={onDelete} className="text-xs text-slate-500 hover:text-rose-400">Eliminar</button>}
        </div>
      </div>
      <CountUp
        value={Number(displayBalance)}
        format={(n) => fmtMoney(n, showingConverted ? displayCurrency : account.currency)}
        className="relative mt-4 block font-display text-2xl font-semibold text-slate-50"
      />
      {showingConverted && (
        <div className="mt-1 text-xs text-slate-500">
          Original: {fmtMoney(account.balance, account.currency)}
        </div>
      )}
      {account.type === "credit_card" && (
        <div className="mt-4 space-y-1 rounded-md bg-slate-950/60 p-3 text-xs text-slate-300">
          {ccQ.data ? (
            <>
              {ccQ.data.dueDay === null && (
                <div className="rounded border border-amber-800 bg-amber-950/30 p-2 text-amber-300">
                  Esta tarjeta usa el cálculo anterior por cantidad de días. Editala una vez para fijar el día de vencimiento de todos los meses.
                </div>
              )}
              <div>
                Cierre del resumen a vencer:{" "}
                <span className="text-slate-100">{fmtDate(ccQ.data.currentCloseDate)}</span>
              </div>
              <div>
                Vencimiento:{" "}
                <span className="text-slate-100">{fmtDate(ccQ.data.currentDueDate)}</span>
              </div>
              <div>
                Resumen actual:
                <StatementBreakdown ars={ccQ.data.currentStatement.ars} usd={ccQ.data.currentStatement.usd} />
              </div>
              <div>
                Próximo cierre: <span className="text-slate-100">{fmtDate(ccQ.data.nextCloseDate)}</span>
              </div>
              <div>
                Próximo vencimiento: <span className="text-slate-100">{fmtDate(ccQ.data.nextDueDate)}</span>
              </div>
              <div>
                Próximo resumen:
                <StatementBreakdown ars={ccQ.data.nextStatement.ars} usd={ccQ.data.nextStatement.usd} />
              </div>
            </>
          ) : (
            <div className="text-slate-500">Cargando estado de tarjeta…</div>
          )}
          <div className={account.canWrite ? "pt-2" : "hidden"}>
            <button
              onClick={() => setPayOpen(true)}
              className="btn-primary w-full rounded-xl px-3 py-1.5 text-xs font-medium"
            >
              Pagar tarjeta
            </button>
          </div>
        </div>
      )}
      {payOpen && (
        <PayModal
          cc={account}
          sources={allAccounts.filter((a) => a.type !== "credit_card" && a.id !== account.id)}
          onClose={() => setPayOpen(false)}
        />
      )}
    </div>
  );
};

const StatementBreakdown = ({ ars, usd }: { ars: string; usd: string }) => {
  const hasArs = Number(ars) !== 0;
  const hasUsd = Number(usd) !== 0;
  if (!hasArs && !hasUsd) {
    return <span className="ml-1 text-slate-100">{fmtMoney("0", "ARS")}</span>;
  }
  return (
    <span className="ml-1 inline-flex flex-wrap gap-x-3 text-slate-100">
      {hasArs && <span>{fmtMoney(ars, "ARS")}</span>}
      {hasUsd && <span>{fmtMoney(usd, "USD")}</span>}
    </span>
  );
};

const PayModal = ({
  cc,
  sources,
  onClose,
}: {
  cc: Account;
  sources: Account[];
  onClose: () => void;
}) => {
  const pay = usePayCreditCard();
  const [sourceId, setSourceId] = useState(sources[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<"ARS" | "USD">(cc.currency);
  const [date, setDate] = useState(localDateInputValue);
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!sourceId || !amount) return;
    try {
      await pay.mutateAsync({ ccAccountId: cc.id, sourceAccountId: sourceId, amount, currency,
        transactionDate: dateInputToIso(date), description: description || undefined });
      onClose();
    } catch (cause) {
      setError(getErrorMessage(cause, "No pudimos registrar el pago."));
    }
  };

  return (
    <ModalBackdrop onClose={onClose}>
      <div
        className="card w-full max-w-md p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 text-base font-semibold">Pagar {cc.name}</div>
        {sources.length === 0 ? (
          <div className="text-sm text-slate-400">
            No tenés cuentas no-tarjeta para pagar desde.
          </div>
        ) : (
          <div className="grid gap-3">
            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-wide text-slate-400">
                Cuenta origen
              </span>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className={inputCls}
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.currency} · {fmtMoney(s.balance, s.currency)})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-[1fr_6rem] gap-2">
              <label className="block space-y-1">
                <span className="text-xs uppercase tracking-wide text-slate-400">Monto</span>
                <input
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={inputCls}
                  placeholder="0.00"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs uppercase tracking-wide text-slate-400">Moneda</span>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as "ARS" | "USD")}
                  className={inputCls}
                >
                  <option>ARS</option>
                  <option>USD</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-wide text-slate-400">Fecha</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs uppercase tracking-wide text-slate-400">
                Descripción (opcional)
              </span>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputCls}
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              {error && <p role="alert" className="text-xs text-rose-400">{error}</p>}
              <button
                onClick={onClose}
                className="btn-soft rounded-xl px-3 py-2 text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={() => void submit()}
                disabled={pay.isPending || !sourceId || !amount}
                className="btn-primary rounded-xl px-3 py-2 text-sm font-medium disabled:opacity-50"
              >
                {pay.isPending ? "Pagando…" : "Confirmar pago"}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalBackdrop>
  );
};

const inputCls =
  "field w-full px-3 py-2 text-sm";

const Field = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) => (
  <label className="block space-y-1">
    <span className="text-xs uppercase tracking-wide text-slate-400">{label}</span>
    {children}
    {error && <span className="text-xs text-red-400">{error}</span>}
  </label>
);

function getErrorMessage(error: unknown, fallback: string) {
  const response = (error as { response?: { data?: { error?: string; message?: string } } })?.response;
  if (response?.data?.error === "account_has_transactions") {
    return "Esta cuenta tiene movimientos. No se puede eliminar ni cambiar su saldo, tipo o moneda directamente.";
  }
  const message = response?.data?.message ?? response?.data?.error;
  return typeof message === "string" && message.trim() ? message.replaceAll("_", " ") : fallback;
}
