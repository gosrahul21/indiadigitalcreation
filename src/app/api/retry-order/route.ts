import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  createDodoCheckoutSession,
  resolveBaseUrl,
  resolveDodoProduct,
} from "@/lib/dodo";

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

    const options = {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "x-api-version": "2023-08-01",
        "x-client-id": process.env.CASHFREE_APP_ID || "",
        "x-client-secret": process.env.CASHFREE_SECRET_KEY || "",
      },
      body: JSON.stringify({
        order_id: cashfreeOrderId,
        customer_details: {
          customer_id: dbOrder.userId || "cust_" + Date.now(),
          customer_phone: dbOrder.customerPhone || "9999999999",
          customer_name: dbOrder.customerName || "Customer",
          customer_email: dbOrder.customerEmail || "customer@example.com",
        },
        order_meta: {
          return_url: `${baseUrl}/checkout/success?order_id=${dbOrder.id}&gateway=cashfree`,
          notify_url: `${baseUrl}/api/webhooks/cashfree`,
        },
        order_amount: dbOrder.totalAmount || 299.0,
        order_currency: "INR",
      }),
    };

    const defaultApiUrl =
      process.env.NODE_ENV === "production"
        ? "https://api.cashfree.com/pg"
        : "https://sandbox.cashfree.com/pg";
    const apiUrl = process.env.CASHFREE_API_URL || defaultApiUrl;
    const response = await fetch(`${apiUrl}/orders`, options);

    if (!response.ok) {
      const err = await response.json();
      console.error("Cashfree Retry Order Error:", err);
      return NextResponse.json(
        { error: "Failed to create retry order", details: err },
        { status: 500 }
      );
    }

    const data = await response.json();
    return NextResponse.json({
      gateway: "cashfree",
      cashfree_mode: apiUrl.includes("sandbox") ? "sandbox" : "production",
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
