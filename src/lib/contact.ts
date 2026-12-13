export const SUPPORT_EMAIL = "contact@truemindlabs.com";
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;

export const WHATSAPP_NUMBER = "7004572140";
export const WHATSAPP_DISPLAY = "+91 70045 72140";
export const WHATSAPP_BASE_URL = `https://wa.me/91${WHATSAPP_NUMBER}`;

export function getWhatsAppSupportUrl(message?: string): string {
  if (!message) {
    return WHATSAPP_BASE_URL;
  }
  return `${WHATSAPP_BASE_URL}?text=${encodeURIComponent(message)}`;
}
