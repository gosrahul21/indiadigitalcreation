export interface UpsellInput {
  upsellProductId: string;
  upsellPrice?: number | string | null;
  headline?: string | null;
  sortOrder?: number;
}

export interface NormalizedUpsell {
  upsellProductId: string;
  upsellPrice: number | null;
  headline: string | null;
  sortOrder: number;
}

/**
 * Validates and deduplicates upsell inputs before persisting via Prisma.
 */
export function normalizeUpsellsInput(
  rawUpsells: unknown,
  currentProductId?: string
): NormalizedUpsell[] {
  if (!Array.isArray(rawUpsells)) {
    return [];
  }

  const seen = new Set<string>();
  const result: NormalizedUpsell[] = [];

  for (let i = 0; i < rawUpsells.length; i++) {
    const item = rawUpsells[i] as UpsellInput | null;
    const targetId =
      item && typeof item.upsellProductId === "string"
        ? item.upsellProductId.trim()
        : "";

    if (!targetId || targetId === currentProductId || seen.has(targetId)) {
      continue;
    }

    seen.add(targetId);

    const parsedPrice =
      item?.upsellPrice !== undefined &&
      item?.upsellPrice !== null &&
      item?.upsellPrice !== ""
        ? Number(item.upsellPrice)
        : null;

    const validPrice =
      parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0
        ? parsedPrice
        : null;

    result.push({
      upsellProductId: targetId,
      upsellPrice: validPrice,
      headline: item?.headline?.trim() || null,
      sortOrder: typeof item?.sortOrder === "number" ? item.sortOrder : result.length,
    });
  }

  return result;
}
