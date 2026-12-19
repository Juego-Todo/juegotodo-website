"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Counts public page views for the admin dashboard. No cookies; respects Do Not Track.
 * The server ignores admin and account pages.
 */
export function PageViewTracker() {
  const pathname = usePathname();
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || pathname === lastPath.current) return;
    const firstView = lastPath.current === null;
    lastPath.current = pathname;
    if (navigator.doNotTrack === "1") return;
    // Admin and account pages aren't counted (the server checks this too).
    if (/^\/(admin|profile|api)(\/|$)/.test(pathname)) return;

    // Only the first page of a visit has a meaningful outside referrer.
    const payload = JSON.stringify({ path: pathname, referrer: firstView ? document.referrer : "" });
    const sent =
      typeof navigator.sendBeacon === "function" &&
      navigator.sendBeacon("/api/track", new Blob([payload], { type: "application/json" }));
    if (!sent) {
      void fetch("/api/track", {
        method: "POST",
        body: payload,
        headers: { "Content-Type": "application/json" },
        keepalive: true,
      }).catch(() => undefined);
    }
  }, [pathname]);

  return null;
}
