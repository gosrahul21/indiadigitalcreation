import crypto from "crypto";

const CASHFREE_API_VERSION = "2023-08-01";

function cleanEnv(value?: string): string {
  return (value || "").trim().replace(/^['"]+|['"]+$/g, "").trim();
}

export interface CashfreeConfig {
  appId: string;
  secretKey: string;
  webhookSecret: string;
  apiUrl: string;
  mode: "sandbox" | "production";
}

export function getCashfreeConfig(): CashfreeConfig {
  const defaultApiUrl =
    process.env.NODE_ENV === "production"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg";
  const apiUrl = (cleanEnv(process.env.CASHFREE_API_URL) || defaultApiUrl).replace(
    /\/+$/,
    ""
  );

  return {
    appId: cleanEnv(process.env.CASHFREE_APP_ID),
    secretKey: cleanEnv(process.env.CASHFREE_SECRET_KEY),
    webhookSecret: cleanEnv(process.env.CASHFREE_WEBHOOK_SECRET),
    apiUrl,
    mode: apiUrl.includes("sandbox") ? "sandbox" : "production",
  };
}

export function normalizeIndianPhone(phone?: string | null): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return "9999999999";
}

export interface CreateCashfreeOrderParams {
  orderId: string;
  amount: number;
  customerId: string;
  customerPhone?: string | null;
  customerName: string;
  customerEmail: string;
  returnUrl: string;
  notifyUrl: string;
}

export async function createCashfreeOrder(params: CreateCashfreeOrderParams) {
  const { appId, secretKey, apiUrl, mode } = getCashfreeConfig();
  if (!appId || !secretKey) {
    throw new Error(
      "Cashfree credentials are not configured (CASHFREE_APP_ID / CASHFREE_SECRET_KEY)."
    );
  }

  const response = await fetch(`${apiUrl}/orders`, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-api-version": CASHFREE_API_VERSION,
      "x-client-id": appId,
      "x-client-secret": secretKey,
    },
    body: JSON.stringify({
      order_id: params.orderId,
      customer_details: {
        customer_id: params.customerId,
        customer_phone: normalizeIndianPhone(params.customerPhone),
        customer_name: params.customerName || "Customer",
        customer_email: params.customerEmail || "customer@example.com",
      },
      order_meta: {
        return_url: params.returnUrl,
        notify_url: params.notifyUrl,
      },
      order_amount: Number(params.amount.toFixed(2)),
      order_currency: "INR",
    }),
  });

  const text = await response.text();
  let data: Record<string, any> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }

  return {
    ok: response.ok && Boolean(data.payment_session_id),
    status: response.status,
    data,
    mode,
  };
}

export async function getCashfreeOrderVerification(
  cashfreeOrderId: string
): Promise<"PAID" | "FAILED" | "PENDING" | null> {
  const { appId, secretKey, apiUrl } = getCashfreeConfig();
  if (!appId || !secretKey) {
    return null;
  }

  const headers = {
    accept: "application/json",
    "x-api-version": CASHFREE_API_VERSION,
    "x-client-id": appId,
    "x-client-secret": secretKey,
  };

  const res = await fetch(
    `${apiUrl}/orders/${encodeURIComponent(cashfreeOrderId)}`,
    { headers, cache: "no-store" }
  );
  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as { order_status?: string };
  const orderStatus = data.order_status;

  if (orderStatus === "PAID") {
    return "PAID";
  }
  if (
    orderStatus === "EXPIRED" ||
    orderStatus === "TERMINATED" ||
    orderStatus === "TERMINATION_REQUESTED"
  ) {
    return "FAILED";
  }

  if (orderStatus === "ACTIVE") {
    const paymentsRes = await fetch(
      `${apiUrl}/orders/${encodeURIComponent(cashfreeOrderId)}/payments`,
      { headers, cache: "no-store" }
    );
    if (paymentsRes.ok) {
      const payments = (await paymentsRes.json()) as Array<{
        payment_status?: string;
      }>;
      if (Array.isArray(payments) && payments.length > 0) {
        if (payments.some((p) => p.payment_status === "SUCCESS")) {
          return "PAID";
        }
        if (payments.some((p) => p.payment_status === "PENDING")) {
          return "PENDING";
        }
        return "FAILED";
      }
    }
  }

  return "PENDING";
}

export function verifyCashfreeWebhookSignature(
  timestamp: string,
  bodyText: string,
  signature: string
): boolean {
  const { webhookSecret, secretKey } = getCashfreeConfig();
  const candidates = [webhookSecret, secretKey].filter(Boolean);
  if (candidates.length === 0) {
    return false;
  }

  const receivedBuf = Buffer.from(signature.trim(), "utf8");
  for (const secret of candidates) {
    const expectedSig = crypto
      .createHmac("sha256", secret)
      .update(timestamp + bodyText)
      .digest("base64");
    const expectedBuf = Buffer.from(expectedSig, "utf8");
    if (
      receivedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(receivedBuf, expectedBuf)
    ) {
      return true;
    }
  }

  return false;
}
