export const META_PIXEL_ID =
  process.env.NEXT_PUBLIC_META_PIXEL_ID || "1736795030930370";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: unknown;
  }
}

/**
 * Safely fires a Meta Pixel standard event in the browser.
 */
export function trackMetaEvent(
  eventName: string,
  params?: Record<string, unknown>,
  eventId?: string
): void {
  if (typeof window === "undefined" || typeof window.fbq !== "function") {
    return;
  }

  if (eventId) {
    window.fbq("track", eventName, params || {}, { eventID: eventId });
    return;
  }

  window.fbq("track", eventName, params || {});
}
