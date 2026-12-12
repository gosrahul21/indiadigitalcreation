"use client";

import Link from "next/link";

interface StickyBuyBarProps {
  product: {
    title: string;
    slug: string;
    price: number;
    coverImage?: string;
    formats: string[];
  };
}

export default function StickyBuyBar({ product }: StickyBuyBarProps) {
  return (
    <div className="sticky bottom-0 z-40 w-full max-w-full overflow-x-clip bg-surface-deep/95 backdrop-blur-md border-t border-border-subtle py-2.5 sm:py-space-sm shadow-2xl">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-margin-mobile lg:px-margin-desktop flex items-center justify-between gap-3 sm:gap-space-md">
        <div className="flex items-center gap-2.5 sm:gap-space-sm min-w-0 flex-1">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-surface-canvas overflow-hidden shrink-0 border border-border-subtle">
            {product.coverImage ? (
              <img
                className="w-full h-full object-cover"
                alt={product.title}
                src={product.coverImage}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[10px] text-text-muted">
                IMG
              </div>
            )}
          </div>
          <div className="min-w-0">
            <div className="font-headline-sm text-[14px] sm:text-[15px] font-bold text-text-editorial leading-tight truncate">
              {product.title}
            </div>
            <div className="font-label-sm text-[10px] text-text-muted uppercase truncate">
              Instant Download
              {product.formats.length > 0 && ` • ${product.formats.join(" + ")}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-space-md shrink-0">
          <span className="font-headline-sm text-[18px] sm:text-[22px] font-bold text-primary-container leading-none">
            ₹{product.price}
          </span>

          <Link
            href={`/checkout?slug=${product.slug}`}
            className="px-3.5 sm:px-space-lg py-2 sm:py-2.5 bg-primary-container hover:bg-surface-tint text-on-primary-fixed font-label-md text-label-md uppercase tracking-wider font-bold shadow-md flex items-center gap-1.5 transition-transform active:scale-95 whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">bolt</span>
            <span>Buy Now</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
