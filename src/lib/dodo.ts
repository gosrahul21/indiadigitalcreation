import crypto from "crypto";
import { convertInrToUsd } from "@/lib/pricing";

export function resolveBaseUrl(req: Request): string {
  const forwardedHost = req.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost || req.headers.get("host")?.split(",")[0]?.trim();
  if (host) {
    const forwardedProto = req.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    const isLocal =
      host.startsWith("localhost") || host.startsWith("127.0.0.1");
    const proto = forwardedProto || (isLocal ? "http" : "https");
    return `${proto}://${host}`.replace(/\/$/, "");
  }
  if (process.env.NEXTAUTH_URL) {
    return process.env.NEXTAUTH_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}

interface DodoProductMapping {
  productId: string;
  usdPrice?: number;
}

export function getDodoBaseUrl(): string {
  const env = process.env.DODO_PAYMENTS_ENVIRONMENT;
  const key = process.env.DODO_PAYMENTS_API_KEY || "";
  if (env === "live_mode" || key.startsWith("dodo_live_")) {
    return "https://live.dodopayments.com";
  }
  return "https://test.dodopayments.com";
}

export function resolveDodoProduct(
  productKey: string | undefined,
  inrPrice: number
): { productId: string; usdPrice: number } {
  let mapped: DodoProductMapping | undefined;

  if (productKey && process.env.DODO_PRODUCT_MAP) {
    try {
      const parsed = JSON.parse(process.env.DODO_PRODUCT_MAP) as Record<
        string,
        string | DodoProductMapping
      >;
      const entry = parsed[productKey];
      if (typeof entry === "string") {
        mapped = { productId: entry };
      } else if (entry && typeof entry === "object" && entry.productId) {
        mapped = entry;
      }
    } catch (err) {
      console.error("Invalid DODO_PRODUCT_MAP JSON:", err);
    }
  }

  const productId = mapped?.productId || process.env.DODO_PAYMENTS_PRODUCT_ID || "";
  const usdPrice =
    typeof mapped?.usdPrice === "number" && mapped.usdPrice > 0
      ? mapped.usdPrice
      : convertInrToUsd(inrPrice);

  return { productId, usdPrice };
}

export interface CreateDodoSessionInput {
  orderId: string;
  dodoProductId: string;
  usdAmount: number;
  customerEmail: string;
  customerName: string;
  customerPhone?: string | null;
  countryCode?: string;
  returnUrl: string;
}

export interface DodoSessionResponse {
  session_id: string;
  checkout_url: string;
}

/**
 * Creates a Dodo Payments Checkout Session via REST API.
 */
export async function createDodoCheckoutSession(
  input: CreateDodoSessionInput
): Promise<DodoSessionResponse> {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("DODO_PAYMENTS_API_KEY is not configured");
  }
  if (!input.dodoProductId) {
    throw new Error("DODO_PAYMENTS_PRODUCT_ID is not configured");
  }

  const amountCents = Math.max(100, Math.round(input.usdAmount * 100));
  const country =
    input.countryCode &&
    input.countryCode !== "OTHER" &&
    /^[A-Z]{2}$/.test(input.countryCode.toUpperCase())
      ? input.countryCode.toUpperCase()
      : undefined;

  const payload: Record<string, unknown> = {
    product_cart: [
      {
        product_id: input.dodoProductId,
        quantity: 1,
        amount: amountCents,
      },
    ],
    customer: {
      email: input.customerEmail,
      name: input.customerName || "Customer",
      ...(input.customerPhone ? { phone_number: input.customerPhone } : {}),
    },
    ...(country ? { billing_address: { country } } : {}),
    metadata: {
      order_id: input.orderId,
    },
    return_url: input.returnUrl,
  };

  const res = await fetch(`${getDodoBaseUrl()}/checkouts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Dodo checkout creation failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as DodoSessionResponse;
}

/**
 * Fetches a Dodo payment directly from Dodo API to confirm status after redirect.
 */
export async function getDodoPayment(paymentId: string): Promise<{
  payment_id: string;
  status: string;
  total_amount?: number;
  currency?: string;
  metadata?: Record<string, string>;
} | null> {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || "").trim();
  if (!apiKey || !paymentId) {
    return null;
  }

  const res = await fetch(`${getDodoBaseUrl()}/payments/${encodeURIComponent(paymentId)}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return null;
  }

  return await res.json();
}

/**
 * Verifies Standard Webhooks signatures (webhook-id, webhook-timestamp, webhook-signature).
 */
export function verifyStandardWebhookSignature(
  rawBody: string,
  headers: Headers,
  secret: string
): boolean {
  const webhookId = headers.get("webhook-id");
  const webhookTimestamp = headers.get("webhook-timestamp");
  const webhookSignature = headers.get("webhook-signature");

  if (!webhookId || !webhookTimestamp || !webhookSignature || !secret) {
    return false;
  }

  const tsSeconds = Number(webhookTimestamp);
  if (!Number.isFinite(tsSeconds)) {
    return false;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > 300) {
    return false;
  }

  const cleanedSecret = secret.replace(/['"]/g, "").trim();
  const keyBytes = cleanedSecret.startsWith("whsec_")
    ? Buffer.from(cleanedSecret.slice("whsec_".length), "base64")
    : Buffer.from(cleanedSecret, "utf8");

  const signedContent = `${webhookId}.${webhookTimestamp}.${rawBody}`;
  const expectedSig = crypto
    .createHmac("sha256", keyBytes)
    .update(signedContent)
    .digest("base64");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  const signatures = webhookSignature.split(/\s+/);
  for (const entry of signatures) {
    const [version, sigValue] = entry.split(",", 2);
    if (version !== "v1" || !sigValue) {
      continue;
    }
    const sigBuf = Buffer.from(sigValue, "utf8");
    if (
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}
