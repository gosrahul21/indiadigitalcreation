import { NextResponse } from "next/server";
import { getCurrencyForGateway, getGatewayForCountry } from "@/lib/pricing";

export const dynamic = "force-dynamic";

function isPrivateOrLocalIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, "").trim();
  if (
    !clean ||
    clean === "::1" ||
    clean === "127.0.0.1" ||
    clean.startsWith("10.") ||
    clean.startsWith("192.168.") ||
    clean.startsWith("fc") ||
    clean.startsWith("fd")
  ) {
    return true;
  }
  const match172 = clean.match(/^172\.(\d+)\./);
  if (match172) {
    const secondOctet = Number(match172[1]);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }
  return false;
}

async function lookupCountryByIp(ip: string): Promise<string | null> {
  try {
    const res = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { country?: string };
    return data.country && /^[A-Z]{2}$/i.test(data.country)
      ? data.country.toUpperCase()
      : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const headerCountry =
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    req.headers.get("cloudfront-viewer-country") ||
    req.headers.get("x-country-code");

  let normalized = (headerCountry || "").trim().toUpperCase();
  let detected = Boolean(
    normalized && normalized !== "XX" && normalized !== "T1"
  );

  if (!detected) {
    const forwardedFor = req.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      "";

    if (clientIp && !isPrivateOrLocalIp(clientIp)) {
      const ipCountry = await lookupCountryByIp(clientIp);
      if (ipCountry) {
        normalized = ipCountry;
        detected = true;
      }
    }
  }

  const country = detected ? normalized : "IN";
  const gateway = getGatewayForCountry(country);
  const currency = getCurrencyForGateway(gateway);

  return NextResponse.json(
    { country, gateway, currency, detected },
    { headers: { "Cache-Control": "no-store" } }
  );
}
