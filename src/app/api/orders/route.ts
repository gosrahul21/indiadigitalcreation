import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDodoPayment } from "@/lib/dodo";
import { getCashfreeOrderVerification } from "@/lib/cashfree";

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
      const cfOrderIdToCheck = latestTx?.cashfreeOrderId?.startsWith(order.id)
        ? latestTx.cashfreeOrderId
        : order.id;
      const cfStatus = await getCashfreeOrderVerification(cfOrderIdToCheck);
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
      } else if (cfStatus === "FAILED") {
        order = await prisma.order.update({
          where: { id: order.id },
          data: { status: "FAILED" },
          include: {
            orderItems: { include: { product: true } },
            transactions: { orderBy: { createdAt: "desc" }, take: 1 },
          },
        });
        await prisma.transaction
          .updateMany({
            where: { orderId: order.id, status: "PENDING" },
            data: { status: "FAILED" },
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
