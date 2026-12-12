import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyStandardWebhookSignature } from "@/lib/dodo";

interface DodoWebhookPayload {
  type?: string;
  data?: {
    payment_id?: string;
    total_amount?: number;
    amount?: number;
    currency?: string;
    metadata?: {
      order_id?: string;
    };
  };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const webhookSecret = process.env.DODO_PAYMENTS_WEBHOOK_KEY || "";

    if (!verifyStandardWebhookSignature(rawBody, req.headers, webhookSecret)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody) as DodoWebhookPayload;
    const eventType = payload.type || "";
    const orderId = payload.data?.metadata?.order_id;
    const paymentId = payload.data?.payment_id;

    if (!orderId) {
      return NextResponse.json({ received: true });
    }

    if (eventType === "payment.succeeded") {
      await prisma.order.update({
        where: { id: orderId },
        data: { status: "PAID" },
      });

      if (paymentId) {
        const externalId = `dodo:${paymentId}`;
        const rawAmount = payload.data?.total_amount ?? payload.data?.amount;
        const majorAmount =
          typeof rawAmount === "number" ? rawAmount / 100 : undefined;

        const existingOrderTx = await prisma.transaction.findFirst({
          where: { orderId, paymentMethod: "DODO_PAYMENTS" },
          orderBy: { createdAt: "desc" },
        });

        await prisma.transaction.upsert({
          where: { cashfreeOrderId: externalId },
          update: { status: "SUCCESS" },
          create: {
            orderId,
            cashfreeOrderId: externalId,
            status: "SUCCESS",
            paymentMethod: "DODO_PAYMENTS",
            amount: majorAmount ?? existingOrderTx?.amount ?? 0,
          },
        });
      }
    } else if (
      eventType === "payment.failed" ||
      eventType === "payment.cancelled"
    ) {
      await prisma.order.updateMany({
        where: { id: orderId, status: "PENDING" },
        data: { status: "FAILED" },
      });
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Dodo webhook error:", error);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}
