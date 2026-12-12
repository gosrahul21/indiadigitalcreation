export type PaymentGateway = "cashfree" | "dodo";
export type SupportedCurrency = "INR" | "USD";

export interface CountryOption {
  code: string;
  name: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: "IN", name: "India" },
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "SG", name: "Singapore" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "NL", name: "Netherlands" },
  { code: "NZ", name: "New Zealand" },
  { code: "OTHER", name: "Other International" },
];

export const DEFAULT_INR_TO_USD_RATE = 85;

/**
 * Maps a country code to the payment gateway: Cashfree for India, Dodo Payments elsewhere.
 */
export function getGatewayForCountry(countryCode?: string | null): PaymentGateway {
  const normalized = (countryCode || "IN").trim().toUpperCase();
  return normalized === "IN" ? "cashfree" : "dodo";
}

export function getCurrencyForGateway(gateway: PaymentGateway): SupportedCurrency {
  return gateway === "cashfree" ? "INR" : "USD";
}

/**
 * Converts an INR amount to USD using NEXT_PUBLIC_INR_TO_USD_RATE (fallback 85).
 */
export function convertInrToUsd(inrAmount: number): number {
  const envRate = Number(process.env.NEXT_PUBLIC_INR_TO_USD_RATE);
  const rate = Number.isFinite(envRate) && envRate > 0 ? envRate : DEFAULT_INR_TO_USD_RATE;
  return Math.max(1, Number((inrAmount / rate).toFixed(2)));
}

export function formatMoney(amount: number, currency: SupportedCurrency): string {
  return currency === "INR" ? `₹${amount}` : `$${amount.toFixed(2)}`;
}
