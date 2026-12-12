"use client";

import { useEffect } from "react";
import { trackMetaEvent } from "@/lib/metaPixel";

interface ProductViewTrackerProps {
  productId: string;
  productTitle: string;
  priceInr: number;
}

/**
 * Fires Meta Pixel ViewContent when a product detail page is viewed.
 */
export default function ProductViewTracker({
  productId,
  productTitle,
  priceInr,
}: ProductViewTrackerProps) {
  useEffect(() => {
    trackMetaEvent("ViewContent", {
      content_ids: [productId],
      content_name: productTitle,
      content_type: "product",
      value: priceInr,
      currency: "INR",
    });
  }, [productId, productTitle, priceInr]);

  return null;
}
