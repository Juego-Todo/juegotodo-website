/**
 * Rules for first-party visitor counting. No app imports, so node:test can load it directly.
 * Nothing here identifies a person: no cookies, no IP stored, and the visitor code changes daily.
 */

/** Pages that aren't part of the public site, or are admin work, aren't counted. */
const EXCLUDED_PREFIXES = ["/api", "/admin", "/profile", "/_next", "/auth"];

export type Device = "mobile" | "tablet" | "desktop";

/** Clean a path for counting, or null when it shouldn't be counted. */
export function normalizeTrackedPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const path = raw.split(/[?#]/)[0].trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 200) return null;
  if (EXCLUDED_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return null;
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : "/";
}

const BOT_PATTERN =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|axios|node-fetch|playwright|puppeteer/i;

export function isLikelyBot(userAgent: string | null | undefined) {
  return !userAgent || BOT_PATTERN.test(userAgent);
}

export function detectDevice(userAgent: string): Device {
  if (/ipad|tablet|(android(?!.*mobile))/i.test(userAgent)) return "tablet";
  if (/mobi|iphone|ipod|android/i.test(userAgent)) return "mobile";
  return "desktop";
}

/** The site a visitor came from, or null for direct visits and links within this site. */
export function referrerHost(referrer: unknown, ownHost: string | null): string | null {
  if (typeof referrer !== "string" || !referrer) return null;
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, "").toLowerCase();
    const own = (ownHost ?? "").split(":")[0].replace(/^www\./, "").toLowerCase();
    if (!host || host === own) return null;
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

/** Calendar day in the Philippines, as YYYY-MM-DD. */
export function manilaDay(date = new Date()) {
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function countryCode(raw: string | null | undefined) {
  return raw && /^[A-Z]{2}$/.test(raw) ? raw : null;
}
