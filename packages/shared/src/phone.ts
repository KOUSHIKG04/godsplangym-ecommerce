export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** A 10-digit Indian mobile number. */
export const PHONE_RE = /^[6-9]\d{9}$/;
export const PIN_RE = /^[1-9]\d{5}$/;

/** Strips spaces, dashes and a leading +91 or 91, so "+91 98450 12345" becomes "9845012345". */
export function normalizePhone(value: string): string {
  return value.replace(/[\s-]/g, "").replace(/^(\+91|91)(?=[6-9]\d{9}$)/, "");
}
