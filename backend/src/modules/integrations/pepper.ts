import { z } from "zod";
import { env } from "../../config/env.js";

// Contract of Pepper's GET /api/export/metron (version 1).
const Money = z.union([z.string(), z.number()]).transform((v) => String(v));

const PepperExport = z.object({
  version: z.literal(1),
  generatedAt: z.string(),
  accounts: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      currency: z.string(),
      active: z.boolean(),
    })
  ),
  payments: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["paid", "pending"]),
      kind: z.string(),
      concept: z.string(),
      period: z.string().nullable(),
      dueDate: z.string(),
      paidAt: z.string().nullable(),
      amount: Money,
      currency: z.string(),
      fxRate: Money.nullable(),
      accountId: z.string().nullable(),
      project: z.object({ id: z.string(), name: z.string(), stage: z.string() }),
      client: z.string(),
    })
  ),
  costs: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      amount: Money,
      currency: z.string(),
      recurrence: z.enum(["ONE_TIME", "MONTHLY"]),
      notes: z.string().nullable(),
      source: z.object({ type: z.string(), name: z.string() }),
      active: z.boolean(),
    })
  ),
});

export type PepperExport = z.infer<typeof PepperExport>;
export type PepperPayment = PepperExport["payments"][number];
export type PepperCost = PepperExport["costs"][number];
export type PepperAccount = PepperExport["accounts"][number];

export class IntegrationError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
  }
}

/** https only; plain http is accepted for local hosts outside production. */
export const normalizeBaseUrl = (raw: string) => {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new IntegrationError("integration_invalid_url");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local && env.NODE_ENV !== "production")) {
    throw new IntegrationError("integration_invalid_url");
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
};

export const fetchPepperExport = async (baseUrl: string, token: string): Promise<PepperExport> => {
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/api/export/metron`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
      redirect: "error",
    });
  } catch {
    throw new IntegrationError("integration_unreachable");
  }
  if (res.status === 401 || res.status === 403) throw new IntegrationError("integration_unauthorized");
  if (res.status === 404) throw new IntegrationError("integration_not_enabled");
  if (!res.ok) throw new IntegrationError("integration_unreachable", `pepper_status_${res.status}`);

  const parsed = PepperExport.safeParse(await res.json().catch(() => null));
  if (!parsed.success) throw new IntegrationError("integration_bad_payload");
  return parsed.data;
};

/** Metron books ARS and USD; dollar stablecoins count as USD. Anything else is skipped. */
export const toMetronCurrency = (asset: string): "ARS" | "USD" | null => {
  const a = asset.trim().toUpperCase();
  if (a === "ARS") return "ARS";
  if (a === "USD" || a === "USDT" || a === "USDC") return "USD";
  return null;
};

export const PEPPER_ACCOUNT_TYPE: Record<string, "checking" | "cash" | "other" | "crypto_wallet"> = {
  BANK: "checking",
  CASH: "cash",
  PLATFORM: "other",
  CRYPTO: "crypto_wallet",
};
