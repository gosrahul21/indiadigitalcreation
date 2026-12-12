import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createDodoCheckoutSession,
  resolveBaseUrl,
  resolveDodoProduct,
} from "@/lib/dodo";
import { createCashfreeOrder } from "@/lib/cashfree";

export async function POST(req: Request) {
  try {
    const { orderId } = await req.json();

    if (!orderId) {
      return NextResponse.json(
        { error: "Order ID is required" },
        { status: 400 }
      );
    }

    const dbOrder = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        orderItems: { include: { product: true } },
        transactions: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });

    if (!dbOrder) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (dbOrder.status === "PAID") {
      return NextResponse.json(
        { error: "Order is already paid" },
        { status: 400 }
      );
    }

    const baseUrl = resolveBaseUrl(req);
    const latestTx = dbOrder.transactions[0];
    const isDodo =
      latestTx?.paymentMethod === "DODO_PAYMENTS" ||
      latestTx?.cashfreeOrderId?.startsWith("dodo:");

    if (isDodo) {
      const product = dbOrder.orderItems[0]?.product;
      const dodoInfo = resolveDodoProduct(
        product?.slug || product?.id,
        product?.price || dbOrder.totalAmount
      );

      const dodoSession = await createDodoCheckoutSession({
        orderId: dbOrder.id,
        dodoProductId: dodoInfo.productId,
        usdAmount: dbOrder.totalAmount,
        customerEmail: dbOrder.customerEmail || "customer@example.com",
        customerName: dbOrder.customerName || "Customer",
        customerPhone: dbOrder.customerPhone,
        returnUrl: `${baseUrl}/checkout/success?order_id=${dbOrder.id}&gateway=dodo`,
      });

      await prisma.order.update({
        where: { id: dbOrder.id },
        data: { status: "PENDING" },
      });

      return NextResponse.json({
        gateway: "dodo",
        checkout_url: dodoSession.checkout_url,
        session_id: dodoSession.session_id,
      });
    }

    // Generate a unique Cashfree order ID by appending a timestamp to the original DB order ID
    const cashfreeOrderId = `${dbOrder.id}_R${Date.now()}`;
    const retryAmount = dbOrder.totalAmount > 0 ? dbOrder.totalAmount : 299.0;

    const cfResult = await createCashfreeOrder({
      orderId: cashfreeOrderId,
      amount: retryAmount,
      customerId: dbOrder.userId || "cust_" + Date.now(),
      customerPhone: dbOrder.customerPhone,
      customerName: dbOrder.customerName || "Customer",
      customerEmail: dbOrder.customerEmail || "customer@example.com",
      returnUrl: `${baseUrl}/checkout/success?order_id=${dbOrder.id}&gateway=cashfree`,
      notifyUrl: `${baseUrl}/api/webhooks/cashfree`,
    });

    if (!cfResult.ok) {
      console.error("Cashfree Retry Order Error:", cfResult.data);
      return NextResponse.json(
        { error: "Failed to create retry order", details: cfResult.data },
        { status: 500 }
      );
    }

    const data = cfResult.data;

    await prisma.order.update({
      where: { id: dbOrder.id },
      data: { status: "PENDING" },
    });

    await prisma.transaction
      .create({
        data: {
          orderId: dbOrder.id,
          cashfreeOrderId,
          paymentSessionId: data.payment_session_id,
          status: "PENDING",
          paymentMethod: "CASHFREE",
          amount: retryAmount,
        },
      })
      .catch(() => null);

    return NextResponse.json({
      gateway: "cashfree",
      cashfree_mode: cfResult.mode,
      ...data,
    });
  } catch (error) {
    console.error("Order retry failed:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
