import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDodoPayment } from "@/lib/dodo";

async function getCashfreeOrderStatus(orderId: string): Promise<string | null> {
  const appId = (process.env.CASHFREE_APP_ID || "").trim();
  const secret = (process.env.CASHFREE_SECRET_KEY || "").trim();
  if (!appId || !secret) {
    return null;
  }

  const defaultApiUrl =
    process.env.NODE_ENV === "production"
      ? "https://api.cashfree.com/pg"
      : "https://sandbox.cashfree.com/pg";
  const apiUrl = process.env.CASHFREE_API_URL || defaultApiUrl;

  const res = await fetch(`${apiUrl}/orders/${encodeURIComponent(orderId)}`, {
    headers: {
      accept: "application/json",
      "x-api-version": "2023-08-01",
      "x-client-id": appId,
      "x-client-secret": secret,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as { order_status?: string };
  return data.order_status || null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const orderId = searchParams.get("order_id");
  const dodoPaymentId = searchParams.get("payment_id");

  if (!orderId) {
    return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
  }

  try {
    let order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: {
          include: {
            product: true,
          },
        },
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const latestTx = order.transactions[0];
    const isDodo =
      latestTx?.paymentMethod === "DODO_PAYMENTS" ||
      latestTx?.cashfreeOrderId?.startsWith("dodo:");

    // If redirected back from Dodo before webhook arrives, verify directly with Dodo API
    if (order.status === "PENDING" && dodoPaymentId) {
      const payment = await getDodoPayment(dodoPaymentId);
      if (
        payment &&
        payment.metadata?.order_id === order.id &&
        payment.status === "succeeded"
      ) {
        order = await prisma.order.update({
          where: { id: order.id },
          data: { status: "PAID" },
          include: {
            orderItems: { include: { product: true } },
            transactions: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        });

        await prisma.transaction
          .upsert({
            where: { cashfreeOrderId: `dodo:${payment.payment_id}` },
            update: { status: "SUCCESS" },
            create: {
              orderId: order.id,
              cashfreeOrderId: `dodo:${payment.payment_id}`,
              status: "SUCCESS",
              paymentMethod: "DODO_PAYMENTS",
              amount: order.totalAmount,
            },
          })
          .catch(() => null);
      } else if (
        payment &&
        payment.metadata?.order_id === order.id &&
        (payment.status === "failed" || payment.status === "cancelled")
      ) {
        order = await prisma.order.update({
          where: { id: order.id },
          data: { status: "FAILED" },
          include: {
            orderItems: { include: { product: true } },
            transactions: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        });
      }
    } else if (order.status === "PENDING" && !isDodo) {
      // Fallback verification with Cashfree API (helps on localhost or delayed webhooks)
      const cfStatus = await getCashfreeOrderStatus(order.id);
      if (cfStatus === "PAID") {
        order = await prisma.order.update({
          where: { id: order.id },
          data: { status: "PAID" },
          include: {
            orderItems: { include: { product: true } },
            transactions: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        });
        await prisma.transaction
          .updateMany({
            where: { orderId: order.id, status: "PENDING" },
            data: { status: "SUCCESS" },
          })
          .catch(() => null);
      }
    }

    const products = order.orderItems.map((item) => ({
      id: item.product.id,
      slug: item.product.slug,
      title: item.product.title,
      coverImage: item.product.coverImage,
      hostedLink: item.product.hostedLink,
      hostedLinks: item.product.hostedLinks,
      formats: item.product.formats,
    }));

    return NextResponse.json({
      orderId: order.id,
      status: order.status,
      totalAmount: order.totalAmount,
      currency: isDodo ? "USD" : "INR",
      gateway: isDodo ? "dodo" : "cashfree",
      products,
    });
  } catch (error) {
    console.error("Error fetching order details:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
