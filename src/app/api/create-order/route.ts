import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { convertInrToUsd, getGatewayForCountry } from "@/lib/pricing";
import {
  createDodoCheckoutSession,
  resolveBaseUrl,
  resolveDodoProduct,
} from "@/lib/dodo";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const body = await req.json();

    const {
      customer_email,
      customer_name,
      customer_phone,
      order_amount,
      product_id,
      upsell_product_ids,
      country,
    } = body;

    const gateway = getGatewayForCountry(country);

    const product = product_id
      ? await prisma.product.findUnique({ where: { id: product_id } })
      : null;

    if (product_id && !product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const baseInrAmount = product
      ? product.price
      : Number(order_amount) > 0
      ? Number(order_amount)
      : 299.0;

    const requestedUpsellIds = Array.isArray(upsell_product_ids)
      ? upsell_product_ids.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0
        )
      : [];

    const matchedUpsells =
      product && requestedUpsellIds.length > 0
        ? await prisma.productUpsell.findMany({
            where: {
              productId: product.id,
              upsellProductId: { in: requestedUpsellIds },
            },
            include: { upsellProduct: true },
          })
        : [];

    const upsellInrTotal = matchedUpsells.reduce((sum, u) => {
      const price =
        typeof u.upsellPrice === "number" && u.upsellPrice > 0
          ? u.upsellPrice
          : u.upsellProduct.price;
      return sum + price;
    }, 0);

    const inrAmount = baseInrAmount + upsellInrTotal;

    const customerEmail =
      customer_email || session?.user?.email || "customer@example.com";
    const customerName = customer_name || session?.user?.name || "Customer";

    let orderUserId = (session?.user as { id?: string } | undefined)?.id;
    if (!orderUserId && customer_email) {
      let existingUser = await prisma.user.findUnique({
        where: { email: customer_email },
      });

      if (!existingUser) {
        existingUser = await prisma.user.create({
          data: {
            email: customer_email,
            name: customerName || "Guest User",
            emailVerified: null,
          },
        });
      }
      orderUserId = existingUser.id;
    }

    const dodoInfo =
      gateway === "dodo"
        ? resolveDodoProduct(product?.slug || product?.id, inrAmount)
        : null;
    const chargedAmount =
      gateway === "dodo" && dodoInfo ? dodoInfo.usdPrice : inrAmount;

    const orderItemsData = product
      ? [
          {
            productId: product.id,
            price:
              gateway === "dodo"
                ? convertInrToUsd(baseInrAmount)
                : baseInrAmount,
          },
          ...matchedUpsells.map((u) => {
            const uInr =
              typeof u.upsellPrice === "number" && u.upsellPrice > 0
                ? u.upsellPrice
                : u.upsellProduct.price;
            return {
              productId: u.upsellProductId,
              price: gateway === "dodo" ? convertInrToUsd(uInr) : uInr,
            };
          }),
        ]
      : [];

    const dbOrder = await prisma.order.create({
      data: {
        userId: orderUserId,
        customerEmail: customer_email || session?.user?.email || null,
        customerName: customer_name || session?.user?.name || null,
        customerPhone: customer_phone || null,
        totalAmount: chargedAmount,
        status: "PENDING",
        orderItems:
          orderItemsData.length > 0 ? { create: orderItemsData } : undefined,
      },
    });

    const baseUrl = resolveBaseUrl(req);

    if (gateway === "dodo") {
      if (!dodoInfo?.productId) {
        return NextResponse.json(
          {
            error:
              "Dodo Payments product is not configured (set DODO_PAYMENTS_PRODUCT_ID or DODO_PRODUCT_MAP).",
          },
          { status: 500 }
        );
      }

      const dodoSession = await createDodoCheckoutSession({
        orderId: dbOrder.id,
        dodoProductId: dodoInfo.productId,
        usdAmount: chargedAmount,
        customerEmail,
        customerName,
        customerPhone: customer_phone,
        countryCode: country,
        returnUrl: `${baseUrl}/checkout/success?order_id=${dbOrder.id}&gateway=dodo`,
      });

      await prisma.transaction.create({
        data: {
          orderId: dbOrder.id,
          paymentSessionId: dodoSession.session_id,
          status: "PENDING",
          paymentMethod: "DODO_PAYMENTS",
          amount: chargedAmount,
        },
      });

      return NextResponse.json({
        gateway: "dodo",
        order_id: dbOrder.id,
        currency: "USD",
        amount: chargedAmount,
        session_id: dodoSession.session_id,
        checkout_url: dodoSession.checkout_url,
      });
    }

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
        order_id: dbOrder.id,
        customer_details: {
          customer_id: orderUserId || "cust_" + Date.now(),
          customer_phone: customer_phone || "9999999999",
          customer_name: customerName,
          customer_email: customerEmail,
        },
        order_meta: {
          return_url: `${baseUrl}/checkout/success?order_id={order_id}&gateway=cashfree`,
          notify_url: `${baseUrl}/api/webhooks/cashfree`,
        },
        order_amount: chargedAmount,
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
      console.error("Cashfree Order Error:", err);
      return NextResponse.json(
        { error: "Failed to create order", details: err },
        { status: 500 }
      );
    }

    const data = await response.json();

    if (data.payment_session_id) {
      await prisma.transaction
        .create({
          data: {
            orderId: dbOrder.id,
            paymentSessionId: data.payment_session_id,
            status: "PENDING",
            paymentMethod: "CASHFREE",
            amount: chargedAmount,
          },
        })
        .catch(() => null);
    }

    return NextResponse.json({
      gateway: "cashfree",
      cashfree_mode: apiUrl.includes("sandbox") ? "sandbox" : "production",
      currency: "INR",
      amount: chargedAmount,
      ...data,
    });
  } catch (error) {
    console.error("Order creation failed:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Internal Server Error",
      },
      { status: 500 }
    );
  }
}
