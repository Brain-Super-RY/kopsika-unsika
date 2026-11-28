import { timingSafeEqual } from "node:crypto";
import { isValidUuid } from "../../lib/server-validation.ts";

const XENDIT_API_BASE = "https://api.xendit.co";

export interface XenditInvoiceResult {
  id: string;
  invoice_url: string;
  expiry_date?: string;
}

export type ParsedXenditWebhook =
  | {
      ok: true;
      orderId: string;
      status: "paid" | "expired";
      gatewayRef: string | null;
    }
  | { ok: false; error: string };

/** Returns true when XENDIT_SECRET_KEY is configured on the server. */
export function isXenditConfigured(): boolean {
  return Boolean(process.env.XENDIT_SECRET_KEY?.trim());
}

/** Maps Kopsika online payment channel names to Xendit Invoice payment_methods. */
export function mapXenditPaymentMethods(method: string): string[] | undefined {
  switch (method) {
    case "QRIS":
    case "GoPay":
      return ["QRIS"];
    case "OVO":
      return ["OVO"];
    case "DANA":
      return ["DANA"];
    case "ShopeePay":
      return ["SHOPEEPAY"];
    default:
      return undefined;
  }
}

/** Constant-time check for Xendit's x-callback-token webhook header. */
export function verifyXenditWebhookToken(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  const aStr = provided?.trim();
  const bStr = expected?.trim();
  if (!aStr || !bStr) return false;
  const a = Buffer.from(aStr, "utf8");
  const b = Buffer.from(bStr, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Validates Xendit Invoice webhook body and maps status to Kopsika states. */
export function parseXenditWebhookPayload(body: unknown): ParsedXenditWebhook {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Payload webhook Xendit tidak valid." };
  }

  const record = body as Record<string, unknown>;
  const externalId = record.external_id;
  if (!isValidUuid(externalId)) {
    return {
      ok: false,
      error: "external_id pada webhook Xendit harus berupa UUID pesanan.",
    };
  }

  const rawStatus =
    typeof record.status === "string" ? record.status.trim().toUpperCase() : "";

  let mappedStatus: "paid" | "expired" | null = null;
  if (rawStatus === "PAID" || rawStatus === "SETTLED") {
    mappedStatus = "paid";
  } else if (rawStatus === "EXPIRED") {
    mappedStatus = "expired";
  }

  if (!mappedStatus) {
    return {
      ok: false,
      error: `Status invoice Xendit '${rawStatus || "-"}' tidak diproses.`,
    };
  }

  const gatewayRef =
    typeof record.id === "string" && record.id.trim().length > 0
      ? record.id.trim().slice(0, 120)
      : null;

  return {
    ok: true,
    orderId: externalId,
    status: mappedStatus,
    gatewayRef,
  };
}

/** Ensures invoice redirect links only point to valid https:// URLs. */
export function isSafeCheckoutUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function postXenditInvoice(
  secretKey: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const auth = Buffer.from(`${secretKey}:`, "utf8").toString("base64");
  const res = await fetch(`${XENDIT_API_BASE}/v2/invoices`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  return { ok: res.ok, status: res.status, data };
}

/**
 * Creates a Xendit Sandbox/Production invoice for a newly created online order.
 * Retries once without payment_methods filter if a specific channel isn't enabled in sandbox.
 */
export async function createXenditInvoice(params: {
  orderId: string;
  orderCode: string;
  totalAmount: number;
  paymentMethod: string;
  payerEmail?: string | null;
  origin: string;
}): Promise<XenditInvoiceResult> {
  const secretKey = process.env.XENDIT_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error("XENDIT_SECRET_KEY belum dikonfigurasi.");
  }

  const basePayload: Record<string, unknown> = {
    external_id: params.orderId,
    amount: params.totalAmount,
    currency: "IDR",
    invoice_duration: 900,
    description: `Pembayaran Pesanan Kopsika UNSIKA #${params.orderCode}`,
    success_redirect_url: `${params.origin}/pembayaran/${params.orderId}`,
    failure_redirect_url: `${params.origin}/pembayaran/${params.orderId}`,
  };

  if (params.payerEmail) {
    basePayload.payer_email = params.payerEmail;
  }

  const mappedMethods = mapXenditPaymentMethods(params.paymentMethod);
  const firstPayload = mappedMethods
    ? { ...basePayload, payment_methods: mappedMethods }
    : basePayload;

  let response = await postXenditInvoice(secretKey, firstPayload);

  // Retry once without channel restriction if sandbox merchant only enables default invoice methods
  if (!response.ok && response.status === 400 && mappedMethods) {
    response = await postXenditInvoice(secretKey, basePayload);
  }

  if (!response.ok) {
    const msg =
      typeof response.data.message === "string"
        ? response.data.message
        : `HTTP ${response.status}`;
    throw new Error(`Xendit create invoice gagal: ${msg}`);
  }

  const id = typeof response.data.id === "string" ? response.data.id : "";
  const invoiceUrl =
    typeof response.data.invoice_url === "string"
      ? response.data.invoice_url
      : "";

  if (!id || !isSafeCheckoutUrl(invoiceUrl)) {
    throw new Error("Respons invoice Xendit tidak memiliki invoice_url valid.");
  }

  return {
    id,
    invoice_url: invoiceUrl,
    expiry_date:
      typeof response.data.expiry_date === "string"
        ? response.data.expiry_date
        : undefined,
  };
}
