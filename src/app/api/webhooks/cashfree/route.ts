import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyCashfreeWebhookSignature } from "@/lib/cashfree";

export async function POST(req: Request) {
  try {
    const bodyText = await req.text();
    const signature = req.headers.get("x-webhook-signature");
    const timestamp = req.headers.get("x-webhook-timestamp");

    if (!signature || !timestamp) {
      return NextResponse.json({ error: "Missing headers" }, { status: 400 });
    }

    if (!verifyCashfreeWebhookSignature(timestamp, bodyText, signature)) {
      console.error("Invalid Cashfree webhook signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 403 });
    }

    const payload = JSON.parse(bodyText);
    const rawOrderId = payload.data?.order?.order_id;
    const orderId =
      typeof rawOrderId === "string" ? rawOrderId.split("_R")[0] : "";

    if (!orderId) {
      return NextResponse.json({ received: true });
    }

    if (payload.type === "PAYMENT_SUCCESS_WEBHOOK") {
      const cfPaymentId = payload.data?.payment?.cf_payment_id;
      const cashfreePaymentId = cfPaymentId ? String(cfPaymentId) : null;
      const paymentMethod =
        payload.data?.payment?.payment_group || "CASHFREE";

      const updatedOrder = await prisma.order.updateMany({
        where: { id: orderId },
        data: { status: "PAID" },
      });

      if (updatedOrder.count === 0) {
        return NextResponse.json({ received: true });
      }

      const updatedTx = await prisma.transaction.updateMany({
        where: {
          orderId,
          OR: [
            ...(typeof rawOrderId === "string"
              ? [{ cashfreeOrderId: rawOrderId }]
              : []),
            { status: "PENDING" },
          ],
        },
        data: {
          status: "SUCCESS",
          paymentMethod,
        },
      });

      if (updatedTx.count === 0 && cashfreePaymentId) {
        await prisma.transaction.upsert({
          where: { cashfreeOrderId: cashfreePaymentId },
          update: { status: "SUCCESS", paymentMethod },
          create: {
            orderId,
            cashfreeOrderId: cashfreePaymentId,
            status: "SUCCESS",
            amount: payload.data?.order?.order_amount || 0,
            paymentMethod,
          },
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
      await prisma.transaction.updateMany({
        where: { orderId, status: "PENDING" },
        data: {
          status:
            payload.type === "USER_DROPPED_WEBHOOK" ? "USER_DROPPED" : "FAILED",
        },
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
