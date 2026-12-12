/**
 * Extracts a clean display filename from either a full URL or an R2 object key.
 */
export function extractDownloadFilename(urlOrPath: string): string {
  let target = urlOrPath;
  try {
    const url = new URL(urlOrPath);
    target = url.pathname;
  } catch {
    // Object key / relative path — use as-is.
  }

  const parts = target.split("/");
  let filename = parts[parts.length - 1] || "Download File";

  if (filename.includes("-")) {
    const firstDash = filename.indexOf("-");
    if (/^\d+$/.test(filename.substring(0, firstDash))) {
      filename = filename.substring(firstDash + 1);
    }
  }

  try {
    return decodeURIComponent(filename) || "Download File";
  } catch {
    return filename || "Download File";
  }
}

/**
 * Combines a product's primary file and additional bundle files without duplicates.
 */
export function getProductDownloadKeys(
  hostedLink?: string | null,
  hostedLinks?: string[] | null
): string[] {
  return Array.from(
    new Set([
      ...(hostedLink ? [hostedLink] : []),
      ...(Array.isArray(hostedLinks) ? hostedLinks : []),
    ])
  ).filter(Boolean);
}
