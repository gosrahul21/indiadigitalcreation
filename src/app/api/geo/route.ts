import { NextResponse } from "next/server";
import { getCurrencyForGateway, getGatewayForCountry } from "@/lib/pricing";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const override = searchParams.get("country");

  const headerCountry =
    override ||
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    req.headers.get("x-country-code") ||
    "IN";

  const normalized = headerCountry.trim().toUpperCase();
  const country =
    !normalized || normalized === "XX" || normalized === "T1" ? "IN" : normalized;

  const gateway = getGatewayForCountry(country);
  const currency = getCurrencyForGateway(gateway);

  return NextResponse.json({
    country,
    gateway,
    currency,
    detected: Boolean(
      req.headers.get("x-vercel-ip-country") ||
        req.headers.get("cf-ipcountry") ||
        req.headers.get("x-country-code")
    ),
  });
}
