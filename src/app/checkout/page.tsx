"use client";
import { useSession, signIn } from "next-auth/react";
// @ts-ignore
import { load } from "@cashfreepayments/cashfree-js";
import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Footer from "@/components/Footer";
import {
  COUNTRY_OPTIONS,
  convertInrToUsd,
  formatMoney,
  getCurrencyForGateway,
  getGatewayForCountry,
} from "@/lib/pricing";
import { trackMetaEvent } from "@/lib/metaPixel";

interface ProductUpsellItem {
  id: string;
  upsellProductId: string;
  upsellPrice: number | null;
  headline: string | null;
  upsellProduct: {
    id: string;
    slug: string;
    title: string;
    description?: string | null;
    price: number;
    coverImage?: string | null;
    galleryImages: string[];
  };
}

interface Product {
  id: string;
  slug: string;
  title: string;
  description: string;
  price: number;
  coverImage?: string;
  galleryImages: string[];
  formats?: string[];
  upsells?: ProductUpsellItem[];
}

function CheckoutContent() {
  const { data: session, status } = useSession();
  const searchParams = useSearchParams();
  const productSlug = searchParams.get("slug") || searchParams.get("product") || "";

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedUpsellIds, setSelectedUpsellIds] = useState<string[]>([]);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("IN");
  const [countryOptions, setCountryOptions] = useState(COUNTRY_OPTIONS);
  const [detectingRegion, setDetectingRegion] = useState(true);

  useEffect(() => {
    fetch("/api/geo", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.country) {
          const code = String(data.country).toUpperCase();
          const exists = COUNTRY_OPTIONS.some((c) => c.code === code);
          if (!exists && /^[A-Z]{2}$/.test(code)) {
            let label = code;
            try {
              const display = new Intl.DisplayNames(["en"], { type: "region" }).of(code);
              if (display) label = display;
            } catch {
              // Fallback to ISO code if Intl.DisplayNames is unavailable
            }
            setCountryOptions([
              COUNTRY_OPTIONS[0],
              { code, name: label },
              ...COUNTRY_OPTIONS.slice(1),
            ]);
          }
          setCountry(exists || /^[A-Z]{2}$/.test(code) ? code : "OTHER");
        }
      })
      .catch(() => null)
      .finally(() => setDetectingRegion(false));
  }, []);

  useEffect(() => {
    if (session?.user) {
      if (session.user.email) setEmail(session.user.email);
      if (session.user.name) setName(session.user.name);
    }
  }, [session]);

  useEffect(() => {
    if (!productSlug) {
      setLoadingProduct(false);
      return;
    }

    fetch(`/api/admin/products?slug=${encodeURIComponent(productSlug)}`)
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (data && data.id) {
          setProduct(data);
        }
      })
      .catch((e) => console.error("Error fetching product for checkout:", e))
      .finally(() => setLoadingProduct(false));
  }, [productSlug]);

  const gateway = getGatewayForCountry(country);
  const currency = getCurrencyForGateway(gateway);
  const isIndia = gateway === "cashfree";

  const availableUpsells = product?.upsells || [];
  const selectedUpsells = availableUpsells.filter((u) =>
    selectedUpsellIds.includes(u.upsellProductId)
  );

  const inrBasePrice = product ? product.price : 299.0;
  const basePrice = isIndia ? inrBasePrice : convertInrToUsd(inrBasePrice);

  const getUpsellDisplayPrice = (u: ProductUpsellItem) => {
    const inr =
      typeof u.upsellPrice === "number" && u.upsellPrice > 0
        ? u.upsellPrice
        : u.upsellProduct.price;
    return isIndia ? inr : convertInrToUsd(inr);
  };

  const upsellTotal = selectedUpsells.reduce(
    (sum, u) => sum + getUpsellDisplayPrice(u),
    0
  );
  const price = isIndia
    ? inrBasePrice + upsellTotal
    : Number((basePrice + upsellTotal).toFixed(2));

  const toggleUpsell = (upsellProductId: string) => {
    setSelectedUpsellIds((prev) =>
      prev.includes(upsellProductId)
        ? prev.filter((id) => id !== upsellProductId)
        : [...prev, upsellProductId]
    );
  };

  const handlePayment = async () => {
    if (!session?.user?.email && !email) {
      alert("Please provide an email address for license delivery.");
      return;
    }
    if (isIndia && (!phone || phone.length !== 10)) {
      alert("Please provide a valid 10-digit mobile number.");
      return;
    }

    trackMetaEvent("InitiateCheckout", {
      content_ids: product ? [product.id, ...selectedUpsellIds] : [],
      content_name: product?.title || "Digital Product",
      content_type: "product",
      value: price,
      currency,
      num_items: 1 + selectedUpsellIds.length,
    });

    setLoading(true);
    try {
      const res = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_email: session?.user?.email || email,
          customer_name: session?.user?.name || name || "Customer",
          customer_phone: phone || undefined,
          order_amount: inrBasePrice,
          product_id: product?.id,
          upsell_product_ids: selectedUpsellIds,
          country,
        }),
      });
      const data = await res.json();
      if (data.gateway === "dodo" && data.checkout_url) {
        window.location.href = data.checkout_url;
      } else if (data.payment_session_id) {
        const mode =
          data.cashfree_mode ||
          process.env.NEXT_PUBLIC_CASHFREE_ENV ||
          (process.env.NODE_ENV === "production" ? "production" : "sandbox");
        const cashfree = await load({ mode: mode as any });
        if (!cashfree) {
          throw new Error("Unable to load Cashfree checkout. Please disable adblockers and try again.");
        }
        await cashfree.checkout({
          paymentSessionId: data.payment_session_id,
          redirectTarget: "_self",
        });
      } else {
        alert(data.error || "Payment initialization failed");
      }
    } catch (e) {
      console.error(e);
      alert("Error starting payment");
    } finally {
      setLoading(false);
    }
  };

  const coverImage = product?.coverImage || product?.galleryImages[0] || 'https://via.placeholder.com/200x300?text=No+Cover';

  return (
    <div className="flex flex-col w-full max-w-7xl mx-auto space-y-space-3xl">
      <section className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-gutter-desktop items-start" id="checkout-view">
        {/* LEFT COLUMN: STREAMLINED FORM (7 Cols) */}
        <div className="lg:col-span-7 min-w-0 flex flex-col space-y-space-lg sm:space-y-space-xl bg-surface-deep p-4 sm:p-space-lg md:p-space-2xl shadow-xl relative overflow-hidden">
          <div className="absolute -top-3 -right-3 w-16 h-16 bg-surface-tint/5 rounded-full blur-xl pointer-events-none"></div>
          
          <header className="flex flex-col space-y-space-2xs">
            <h1 className="font-headline-lg text-headline-lg text-text-editorial tracking-tight">Checkout</h1>
            <p className="font-body-md text-body-md text-text-muted">
              Complete your order to get instant download access.
            </p>
          </header>

          {/* STEP 1: CUSTOMER DETAILS */}
          <fieldset className="flex flex-col space-y-space-md border-0 p-0 m-0">
            <legend className="flex items-center justify-between w-full pb-space-xs">
              <span className="font-label-lg text-label-lg uppercase text-text-editorial tracking-wider flex items-center gap-space-xs">
                <span className="w-5 h-5 flex items-center justify-center bg-surface-canvas text-surface-tint font-label-sm text-label-sm">01</span>
                Your Details
              </span>
            </legend>
            {status === "authenticated" && session?.user ? (
              <div className="flex flex-col space-y-space-md">
                <div className="bg-surface-container-lowest p-space-md flex items-center justify-between border border-border-subtle">
                  <div>
                    <div className="font-label-sm text-label-sm uppercase text-text-muted mb-1">Signed in as</div>
                    <div className="font-headline-sm text-headline-sm text-text-editorial">{session.user.name}</div>
                    <div className="font-body-sm text-body-sm text-surface-tint">{session.user.email}</div>
                  </div>
                  <span className="material-symbols-outlined text-surface-tint text-3xl">verified_user</span>
                </div>
                <div className="flex flex-col space-y-space-3xs">
                  <label className="font-label-sm text-label-sm uppercase text-text-muted" htmlFor="cust-phone-auth">
                    Mobile Number {isIndia ? "" : "(Optional)"}
                  </label>
                  <input 
                    onChange={e => setPhone(isIndia ? e.target.value.replace(/\D/g, '') : e.target.value)} 
                    value={phone} 
                    className="w-full bg-surface-container-lowest text-text-editorial px-space-md py-space-sm font-body-md text-body-md outline-none focus:ring-1 focus:ring-surface-tint transition-all" 
                    id="cust-phone-auth" 
                    placeholder={isIndia ? "10-digit mobile number" : "+1 555 123 4567"} 
                    required={isIndia}
                    type="tel" 
                    maxLength={isIndia ? 10 : 20}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col space-y-space-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  <div className="flex flex-col space-y-space-3xs md:col-span-2">
                    <label className="font-label-sm text-label-sm uppercase text-text-muted" htmlFor="cust-email">Email Address</label>
                    <div className="relative">
                      <input onChange={e => setEmail(e.target.value)} value={email} className="w-full bg-surface-container-lowest text-text-editorial px-space-md py-space-sm font-body-md text-body-md outline-none focus:ring-1 focus:ring-surface-tint transition-all" id="cust-email" placeholder="you@example.com" required type="email" />
                      {email && <span className="material-symbols-outlined absolute right-space-sm top-1/2 -translate-y-1/2 text-surface-tint text-base">verified</span>}
                    </div>
                    <span className="font-body-sm text-body-sm text-text-muted pt-1">We&apos;ll send your download link and receipt here.</span>
                  </div>
                  <div className="flex flex-col space-y-space-3xs md:col-span-1">
                    <label className="font-label-sm text-label-sm uppercase text-text-muted" htmlFor="cust-name">Full Name</label>
                    <input onChange={e => setName(e.target.value)} value={name} className="w-full bg-surface-container-lowest text-text-editorial px-space-md py-space-sm font-body-md text-body-md outline-none focus:ring-1 focus:ring-surface-tint transition-all" id="cust-name" placeholder="Your name" required type="text" />
                  </div>
                  <div className="flex flex-col space-y-space-3xs md:col-span-1">
                    <label className="font-label-sm text-label-sm uppercase text-text-muted" htmlFor="cust-phone-guest">
                      Mobile Number {isIndia ? "" : "(Optional)"}
                    </label>
                    <input 
                      onChange={e => setPhone(isIndia ? e.target.value.replace(/\D/g, '') : e.target.value)} 
                      value={phone} 
                      className="w-full bg-surface-container-lowest text-text-editorial px-space-md py-space-sm font-body-md text-body-md outline-none focus:ring-1 focus:ring-surface-tint transition-all" 
                      id="cust-phone-guest" 
                      placeholder={isIndia ? "10-digit mobile number" : "+1 555 123 4567"} 
                      required={isIndia}
                      type="tel" 
                      maxLength={isIndia ? 10 : 20}
                    />
                  </div>
                </div>
                <div className="pt-1 flex flex-col space-y-space-sm">
                  <div className="flex items-center gap-space-sm">
                    <div className="h-px bg-border-subtle flex-1"></div>
                    <span className="font-label-sm text-label-sm text-text-muted uppercase tracking-wider">or</span>
                    <div className="h-px bg-border-subtle flex-1"></div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signIn("google")}
                    className="w-full bg-surface-container-lowest hover:bg-surface-card text-text-editorial font-body-sm font-medium py-2.5 px-4 flex items-center justify-center gap-2.5 border border-border-subtle hover:border-border-active transition-colors"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    <span>Continue with Google</span>
                  </button>
                </div>
              </div>
            )}
          </fieldset>

          {/* STEP 2: BILLING COUNTRY & PAYMENT METHOD */}
          <fieldset className="flex flex-col space-y-space-md pt-space-xs border-0 p-0 m-0">
            <legend className="flex items-center justify-between w-full pb-space-xs">
              <span className="font-label-lg text-label-lg uppercase text-text-editorial tracking-wider pt-4 flex items-center gap-space-xs">
                <span className="w-5 h-5 flex items-center justify-center bg-surface-canvas text-surface-tint font-label-sm text-label-sm">02</span>
                Payment
              </span>
            </legend>

            <div className="flex flex-col space-y-space-3xs">
              <label className="font-label-sm text-label-sm uppercase text-text-muted" htmlFor="billing-country">
                Country
              </label>
              <select
                id="billing-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full bg-surface-container-lowest text-text-editorial px-space-md py-space-sm font-body-md text-body-md outline-none focus:ring-1 focus:ring-surface-tint transition-all border border-border-subtle"
              >
                {countryOptions.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            
            <div className="bg-surface-container-lowest px-space-md py-space-sm flex items-center gap-space-sm border border-border-subtle">
              <span className="material-symbols-outlined text-surface-tint text-xl shrink-0">
                lock
              </span>
              <span className="font-body-sm text-body-sm text-text-muted">
                {isIndia
                  ? "Pay securely via UPI (GPay, PhonePe, Paytm), Cards, or NetBanking."
                  : "Pay securely via Card, Apple Pay, Google Pay, or PayPal."}
              </span>
            </div>
          </fieldset>

          {/* OPTIONAL ORDER BUMP UPSELLS */}
          {availableUpsells.length > 0 && (
            <div className="flex flex-col space-y-space-sm pt-space-xs">
              {availableUpsells.map((u) => {
                const isSelected = selectedUpsellIds.includes(u.upsellProductId);
                const bumpPrice = getUpsellDisplayPrice(u);
                const regularPrice = isIndia
                  ? u.upsellProduct.price
                  : convertInrToUsd(u.upsellProduct.price);
                return (
                  <label
                    key={u.id}
                    className={`cursor-pointer border p-space-md flex items-start gap-space-md transition-colors ${
                      isSelected
                        ? "bg-surface-canvas border-surface-tint"
                        : "bg-surface-container-lowest border-border-subtle hover:border-border-active"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleUpsell(u.upsellProductId)}
                      className="mt-1 h-4 w-4 accent-[#FF6B35] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-label-sm text-label-sm uppercase tracking-wider text-surface-tint font-bold">
                          One-Time Offer • Add to Order
                        </span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-headline-sm text-headline-sm text-text-editorial font-bold">
                            +{formatMoney(bumpPrice, currency)}
                          </span>
                          {bumpPrice < regularPrice && (
                            <span className="font-body-sm text-body-sm text-text-muted line-through">
                              {formatMoney(regularPrice, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-headline-sm text-headline-sm text-text-editorial mt-1">
                        {u.upsellProduct.title}
                      </div>
                      <p className="font-body-sm text-body-sm text-text-muted mt-0.5">
                        {u.headline ||
                          u.upsellProduct.description ||
                          "Instant digital download bundled with your order."}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {/* SUBMIT CTA */}
          <div className="flex flex-col space-y-space-xs pt-space-xs">
            <button 
              disabled={loading || loadingProduct || detectingRegion} 
              className="w-full group bg-surface-tint hover:bg-primary-container active:bg-primary-fixed text-on-primary-fixed font-label-lg text-label-lg uppercase py-space-md px-space-xl flex items-center justify-between tracking-wider shadow-lg transition-transform hover:-translate-y-0.5 disabled:opacity-50 disabled:cursor-not-allowed" 
              onClick={handlePayment}
            >
              <span className="flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-lg">{loading ? 'hourglass_empty' : 'bolt'}</span>
                {loading ? 'Processing payment...' : `Pay ${formatMoney(price, currency)}`}
              </span>
              <span className="group-hover:translate-x-1 transition-transform">→</span>
            </button>
            <p className="font-body-sm text-body-sm text-text-muted text-center pt-space-2xs">
              Instant download after payment — also sent to your email.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: ORDER SUMMARY & INSTANT PREVIEW (5 Cols) */}
        <div className="lg:col-span-5 min-w-0 flex flex-col space-y-space-lg">
          <div className="bg-surface-card p-4 sm:p-space-lg shadow-xl relative overflow-hidden">
            {loadingProduct ? (
              <div className="p-space-xl text-center text-body-sm text-text-muted animate-pulse">
                Loading order details...
              </div>
            ) : (
              <div className="flex items-start gap-3 sm:gap-space-md">
                <div className="w-20 h-28 sm:w-24 sm:h-32 shrink-0 bg-surface-canvas overflow-hidden relative shadow-md">
                  <img 
                    className="w-full h-full object-cover" 
                    src={coverImage} 
                    alt={product?.title || "Product Cover"}
                  />
                </div>
                
                <div className="flex flex-col justify-between flex-1 min-w-0">
                  <div>
                    <div className="font-label-sm text-label-sm uppercase tracking-wider text-surface-tint mb-space-2xs">
                      Instant PDF Download
                    </div>
                    <h2 className="font-headline-sm text-headline-sm text-text-editorial leading-tight line-clamp-2">
                      {product?.title || "Digital Download"}
                    </h2>
                  </div>
                  <div className="mt-space-sm flex items-baseline gap-space-xs">
                    <span className="font-headline-md text-headline-md text-text-editorial font-bold">{formatMoney(basePrice, currency)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Line Item Summary */}
            <div className="mt-space-lg pt-space-md border-t border-border-subtle flex flex-col space-y-space-xs">
              <div className="font-label-sm text-label-sm uppercase tracking-wider text-text-muted mb-space-2xs">
                Order Summary
              </div>
              <div className="flex justify-between font-body-sm text-body-sm text-text-muted">
                <span>Subtotal</span>
                <span>{formatMoney(basePrice, currency)}</span>
              </div>
              {selectedUpsells.map((u) => (
                <div
                  key={u.id}
                  className="flex justify-between font-body-sm text-body-sm text-text-editorial"
                >
                  <span className="truncate pr-2">+ {u.upsellProduct.title}</span>
                  <span className="shrink-0 font-medium">
                    {formatMoney(getUpsellDisplayPrice(u), currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between font-body-sm text-body-sm text-text-muted">
                <span>GST / Tax</span>
                <span>{isIndia ? "Included" : "Calculated at checkout"}</span>
              </div>
              <div className="pt-space-xs border-t border-border-subtle flex justify-between items-baseline">
                <span className="font-label-lg text-label-lg uppercase text-text-editorial font-bold">Total</span>
                <span className="font-display-hero text-headline-md md:text-headline-lg lg:text-display-hero-mobile text-surface-tint font-bold shrink overflow-hidden text-ellipsis text-right leading-none">{formatMoney(price, currency)}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <>
      <header className="fixed top-0 left-0 right-0 w-full z-50 bg-surface-deep/95 backdrop-blur-md border-b border-border-subtle">
        <div className="h-16 max-w-7xl mx-auto px-3 sm:px-margin-mobile md:px-margin-desktop flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2 min-w-0 group">
            <div className="w-8 h-8 rounded bg-surface-tint text-on-primary flex items-center justify-center font-label-md font-bold text-label-md tracking-wider shrink-0">
              TML
            </div>
            <span className="font-headline-sm text-[15px] sm:text-[18px] uppercase tracking-wider text-text-editorial truncate">
              TrueMind<span className="text-surface-tint">Labs</span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5 text-text-muted font-label-sm text-label-sm uppercase tracking-wider shrink-0">
            <span className="material-symbols-outlined text-[16px] text-surface-tint">lock</span>
            <span>Secure Checkout</span>
          </div>
        </div>
      </header>
      <main className="w-full max-w-full overflow-x-clip min-h-screen flex items-start lg:items-center justify-center pt-20 sm:pt-24 pb-12 px-3 sm:px-margin-mobile md:px-margin-desktop bg-surface text-on-surface">
        <Suspense fallback={<div className="text-text-editorial py-20">Loading Checkout...</div>}>
          <CheckoutContent />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
