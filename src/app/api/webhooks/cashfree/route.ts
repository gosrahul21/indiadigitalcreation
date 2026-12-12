import { NextResponse } from "next/server";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";

function verifyCashfreeSignature(
  timestamp: string,
  bodyText: string,
  signature: string
): boolean {
  const candidates = [
    process.env.CASHFREE_WEBHOOK_SECRET,
    process.env.CASHFREE_SECRET_KEY,
  ]
    .map((s) => (s || "").replace(/['"]/g, "").trim())
    .filter(Boolean);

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

export async function POST(req: Request) {
  try {
    const bodyText = await req.text();
    const signature = req.headers.get("x-webhook-signature");
    const timestamp = req.headers.get("x-webhook-timestamp");

    if (!signature || !timestamp) {
      return NextResponse.json({ error: "Missing headers" }, { status: 400 });
    }

    if (!verifyCashfreeSignature(timestamp, bodyText, signature)) {
      console.error("Invalid Cashfree webhook signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
    }

    const payload = JSON.parse(bodyText);
    const rawOrderId = payload.data?.order?.order_id;
    const orderId = typeof rawOrderId === "string" ? rawOrderId.split("_R")[0] : "";

    if (!orderId) {
      return NextResponse.json({ received: true });
    }

    if (payload.type === "PAYMENT_SUCCESS_WEBHOOK") {
      const cfPaymentId = payload.data?.payment?.cf_payment_id;
      const cashfreePaymentId = cfPaymentId ? String(cfPaymentId) : null;

      await prisma.order.update({
        where: { id: orderId },
        data: { status: "PAID" },
      });

      if (cashfreePaymentId) {
        await prisma.transaction.upsert({
          where: { cashfreeOrderId: cashfreePaymentId },
          update: { status: "SUCCESS" },
          create: {
            orderId,
            cashfreeOrderId: cashfreePaymentId,
            status: "SUCCESS",
            amount: payload.data?.order?.order_amount || 0,
            paymentMethod: payload.data?.payment?.payment_group || "CASHFREE",
          },
        });
      } else {
        await prisma.transaction.updateMany({
          where: { orderId, status: "PENDING" },
          data: { status: "SUCCESS" },
        });
      }
    } else if (
      payload.type === "PAYMENT_FAILED_WEBHOOK" ||
      payload.type === "USER_DROPPED_WEBHOOK"
    ) {
      // Only mark FAILED if still PENDING so delayed events never overwrite a PAID order
      await prisma.order.updateMany({
        where: { id: orderId, status: "PENDING" },
        data: { status: "FAILED" },
      });
    } else {
      console.log("Received unhandled Cashfree webhook type:", payload.type);
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
