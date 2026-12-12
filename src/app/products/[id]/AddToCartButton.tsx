"use client";

import Link from "next/link";
import { trackMetaEvent } from "@/lib/metaPixel";

export default function AddToCartButton({ product }: { product: any }) {
  const handleBuyClick = () => {
    trackMetaEvent("AddToCart", {
      content_ids: [product.id],
      content_name: product.title,
      content_type: "product",
      value: product.price,
      currency: "INR",
    });
  };

  return (
    <div className="flex flex-col gap-space-xs pt-space-xs">
      <Link
        href={`/checkout?slug=${product.slug}`}
        onClick={handleBuyClick}
        className="w-full py-space-md bg-primary-container text-on-primary-fixed hover:bg-surface-tint font-label-lg text-label-lg uppercase tracking-wider py-3.5 font-bold shadow-lg flex items-center justify-center gap-space-sm transition-transform active:scale-[0.99]"
      >
        <span className="material-symbols-outlined text-[20px]">bolt</span>
        <span>BUY NOW — ₹{product.price}</span>
        <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
      </Link>
    </div>
  );
}
