import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ProductDynamicSections from "./components/ProductDynamicSections";
import AddToCartButton from "./AddToCartButton";
import Link from "next/link";
import StickyBuyBar from "./components/StickyBuyBar";
import ProductHeroGallery from "./components/ProductHeroGallery";
import ProductViewTracker from "@/components/ProductViewTracker";
import ProductDescription from "@/components/ProductDescription";
import {
  SUPPORT_EMAIL,
  SUPPORT_MAILTO,
  WHATSAPP_DISPLAY,
  getWhatsAppSupportUrl,
} from "@/lib/contact";

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let product = await prisma.product.findUnique({
    where: { slug: id },
  });

  if (!product) {
    product = await prisma.product
      .findUnique({
        where: { id },
      })
      .catch(() => null);
  }

  if (!product) {
    notFound();
  }

  const formats: string[] = Array.isArray(product.formats)
    ? (product.formats as string[])
    : [];
  const coverImage =
    product.coverImage ||
    product.galleryImages[0] ||
    "https://via.placeholder.com/400x600?text=No+Cover";
  const gallery =
    product.galleryImages.length > 0 ? product.galleryImages : [coverImage];
  const hasSamples =
    Array.isArray(product.spreadImages) && product.spreadImages.length > 0;

  return (
    <>
      <ProductViewTracker
        productId={product.id}
        productTitle={product.title}
        priceInr={product.price}
      />
      <main className="w-full max-w-full overflow-x-clip bg-surface min-h-screen">
        <div className="flex flex-col w-full bg-surface text-on-surface">
          {/* DEDICATED OVERLINE BAR */}
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-margin-mobile lg:px-margin-desktop pt-space-md sm:pt-space-lg pb-space-xs sm:pb-space-sm flex flex-wrap items-center justify-between gap-space-xs font-label-sm text-label-sm uppercase tracking-widest text-text-muted">
            <div className="flex items-center gap-space-xs min-w-0">
              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-surface-tint text-on-primary font-bold tracking-wider">
                TML
              </span>
              <span className="text-text-editorial font-semibold truncate">
                TrueMindLabs
              </span>
              <span>•</span>
              <span className="text-primary-container truncate">
                Digital Edition
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-space-md">
              <span className="flex items-center gap-1 text-primary-container font-bold">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-container"></span>
                INSTANT DIGITAL DELIVERY
              </span>
              <span className="text-border-subtle">•</span>
              <span>LIFETIME ACCESS</span>
            </div>
          </div>

          {/* SECTION 1: DUAL COLUMN HERO PURCHASE SUITE */}
          <section className="w-full max-w-[1440px] mx-auto px-4 sm:px-margin-mobile lg:px-margin-desktop py-space-sm sm:py-space-md lg:py-space-xl">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-gutter-desktop items-start">
              {/* LEFT COLUMN: BOOK MOCKUP & GALLERY */}
              <ProductHeroGallery
                title={product.title}
                coverImage={coverImage}
                galleryImages={gallery}
                hasSamples={hasSamples}
              />

              {/* RIGHT COLUMN: PRODUCT PURCHASING ENGINE */}
              <div className="lg:col-span-6 min-w-0 flex flex-col gap-space-md bg-surface-deep p-4 sm:p-space-lg lg:p-space-xl shadow-xl">
                {/* Category & Format Meta */}
                <div className="flex flex-wrap items-center gap-space-xs">
                  <span className="bg-surface-canvas text-primary-container font-label-sm text-label-sm px-2.5 py-1 tracking-widest uppercase">
                    DIGITAL DOWNLOAD
                  </span>
                  {formats.map((f, i) => (
                    <span
                      key={i}
                      className="bg-surface-container-high text-text-editorial font-label-sm text-label-sm px-2.5 py-1 tracking-widest uppercase"
                    >
                      {f}
                    </span>
                  ))}
                </div>

                {/* Title */}
                <h1 className="font-headline-lg text-headline-lg text-text-editorial tracking-tight break-words">
                  {product.title}
                </h1>

                {/* Price & Primary CTAs kept above the fold on mobile & desktop */}
                <div className="bg-surface-canvas p-space-md flex items-end justify-between gap-space-md border border-border-subtle">
                  <div className="flex flex-col">
                    <span className="font-label-sm text-label-sm uppercase tracking-wider text-text-muted">
                      Price
                    </span>
                    <div className="flex items-baseline gap-space-sm mt-1">
                      <span className="font-headline-lg text-headline-lg font-bold text-primary-container">
                        ₹{product.price}
                      </span>
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end">
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-text-muted">
                      Instant Access
                    </span>
                    <span className="font-label-sm text-[11px] text-text-editorial font-mono">
                      INR / Global USD
                    </span>
                  </div>
                </div>

                <AddToCartButton product={product} />

                {/* Trust & Payment Confidence Strip */}
                <div className="bg-surface-container p-space-md space-y-space-xs font-body-sm text-body-sm text-text-muted border border-border-subtle">
                  <div className="flex items-start gap-space-xs">
                    <span className="material-symbols-outlined text-primary-container text-[18px] shrink-0">
                      bolt
                    </span>
                    <span className="text-text-editorial">
                      <strong className="font-semibold text-primary">
                        Instant Download:
                      </strong>{" "}
                      Access your files immediately after payment — no waiting, no
                      shipping.
                    </span>
                  </div>
                  <div className="flex items-start gap-space-xs">
                    <span className="material-symbols-outlined text-primary-container text-[18px] shrink-0">
                      devices
                    </span>
                    <span>
                      <strong className="font-semibold text-text-editorial">
                        Use Anywhere:
                      </strong>{" "}
                      Download, read, or print anytime across phone, tablet, or laptop.
                    </span>
                  </div>
                  <div className="flex items-start gap-space-xs">
                    <span className="material-symbols-outlined text-primary-container text-[18px] shrink-0">
                      lock
                    </span>
                    <span>
                      <strong className="font-semibold text-text-editorial">
                        256-Bit SSL Checkout:
                      </strong>{" "}
                      UPI, Cards, NetBanking, Apple Pay &amp; Global Cards accepted.
                    </span>
                  </div>
                  <div className="pt-2 border-t border-border-subtle flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-label-sm uppercase tracking-wider">
                    <Link
                      href="/refunds"
                      className="text-text-muted hover:text-primary-container transition-colors"
                    >
                      Refund Policy
                    </Link>
                    <Link
                      href="/contact"
                      className="text-text-muted hover:text-primary-container transition-colors"
                    >
                      Need Help? Contact Support
                    </Link>
                    <a
                      href={getWhatsAppSupportUrl(
                        `Hi TrueMindLabs team, I have a question about ${product.title}.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-text-muted hover:text-primary-container transition-colors"
                    >
                      WhatsApp: {WHATSAPP_DISPLAY}
                    </a>
                  </div>
                </div>

                {/* Formatted Product Description */}
                {product.description && (
                  <div className="pt-space-xs border-t border-border-subtle">
                    <ProductDescription text={product.description} />
                  </div>
                )}

                {/* Honest Digital Spec Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-xs pt-space-xs font-mono text-[11px] text-text-muted uppercase">
                  <div className="bg-surface-container-low p-2.5">
                    <span className="block text-[9px] text-text-muted">
                      Delivery
                    </span>
                    <span className="text-text-editorial font-bold">
                      Instant Link
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5">
                    <span className="block text-[9px] text-text-muted">
                      Formats
                    </span>
                    <span className="text-text-editorial font-bold truncate block">
                      {formats.length > 0 ? formats.join(" / ") : "PDF"}
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5">
                    <span className="block text-[9px] text-text-muted">
                      Access
                    </span>
                    <span className="text-text-editorial font-bold">
                      Lifetime
                    </span>
                  </div>
                  <div className="bg-surface-container-low p-2.5">
                    <span className="block text-[9px] text-text-muted">
                      Support
                    </span>
                    <span className="text-text-editorial font-bold">
                      Email &amp; WhatsApp
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <ProductDynamicSections productSlug={product.slug} />

          <StickyBuyBar
            product={{
              title: product.title,
              slug: product.slug,
              price: product.price,
              coverImage: coverImage,
              formats: formats,
            }}
          />

          <footer className="w-full bg-surface-deep border-t border-border-subtle py-space-lg">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-margin-mobile lg:px-margin-desktop flex flex-col sm:flex-row items-center justify-between gap-space-sm font-label-sm text-label-sm uppercase tracking-wider text-text-muted">
              <div>© {new Date().getFullYear()} TrueMindLabs. All rights reserved.</div>
              <div className="flex flex-wrap items-center gap-space-md">
                <Link href="/refunds" className="hover:text-text-editorial transition-colors">
                  Refunds &amp; Cancellations
                </Link>
                <Link href="/terms" className="hover:text-text-editorial transition-colors">
                  Terms &amp; Conditions
                </Link>
                <Link href="/contact" className="hover:text-text-editorial transition-colors">
                  Contact Support
                </Link>
                <a
                  href={getWhatsAppSupportUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-text-editorial transition-colors"
                >
                  WhatsApp: {WHATSAPP_DISPLAY}
                </a>
                <a href={SUPPORT_MAILTO} className="hover:text-text-editorial transition-colors">
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>
          </footer>
        </div>
      </main>
    </>
  );
}
