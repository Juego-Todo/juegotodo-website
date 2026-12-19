"use client";

import { useEffect, useState } from "react";
import { isOverviewSnapshot, type OverviewSnapshot } from "@/lib/admin/overview";
import { adminFetch } from "@/lib/auth/admin-fetch";
import { getAllStoredUsers } from "@/lib/auth/storage";
import { getAllOrders } from "@/lib/commerce/storage";
import { fetchAllLicenseApplications } from "@/lib/licenses/storage";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const CACHE_KEY = "juego-todo.admin.overview";
const UPDATE_EVENT = "juego-todo:admin-overview";
const STALE_MS = 3 * 60_000;

export function readCache(): OverviewSnapshot | null {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(CACHE_KEY) ?? "null") as unknown;
    return isOverviewSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCache(snapshot: OverviewSnapshot) {
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
    window.dispatchEvent(new Event(UPDATE_EVENT));
  } catch {
    // Storage full or blocked: the overview still works without the cache.
  }
}

/** Local demo mode (no Supabase): count from browser storage in one pass. */
async function loadLocalSnapshot(): Promise<OverviewSnapshot> {
  const [applications, orders, users] = await Promise.all([
    fetchAllLicenseApplications(),
    getAllOrders(),
    getAllStoredUsers(),
  ]);
  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  return {
    membershipPayments: 0,
    membershipReviews: 0,
    licenseReviews: applications.filter((item) => item.status === "pending" || item.status === "needs_info").length,
    ordersToVerify: orders.filter((order) => order.payment.status === "awaiting_verification").length,
    ordersToShip: orders.filter((order) => ["payment_received", "processing", "packed"].includes(order.status)).length,
    newInquiries: 0,
    fighterClaims: 0,
    lowStock: 0,
    totalMembers: users.length,
    newMembers30d: users.filter((user) => now - new Date(user.createdAt).getTime() <= 30 * 86_400_000).length,
    ordersThisMonth: orders.filter((order) => new Date(order.createdAt).getTime() >= monthStart).length,
    upcomingEvents: 0,
    nextEvent: null,
    fighters: 0,
    generatedAt: new Date().toISOString(),
  };
}

export async function loadSnapshot(): Promise<OverviewSnapshot> {
  if (!isSupabaseConfigured()) return loadLocalSnapshot();
  const response = await adminFetch("/api/admin/overview");
  const payload = (await response.json().catch(() => ({}))) as { snapshot?: unknown; error?: string };
  if (!response.ok || !isOverviewSnapshot(payload.snapshot)) {
    throw new Error(payload.error || "Unable to load the overview.");
  }
  return payload.snapshot;
}

/**
 * Latest overview counts for small UI like tab badges. Uses the session cache first and refreshes
 * at most every few minutes; the Overview panel's own refresh updates it through UPDATE_EVENT.
 */
export function useOverviewSnapshot(enabled: boolean): OverviewSnapshot | null {
  const [snapshot, setSnapshot] = useState<OverviewSnapshot | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const sync = () => {
      const cached = readCache();
      if (!cancelled && cached) setSnapshot(cached);
      return cached;
    };
    const cached = sync();
    const stale = !cached || Date.now() - new Date(cached.generatedAt).getTime() > STALE_MS;
    if (stale) {
      loadSnapshot()
        .then((next) => {
          if (!cancelled) writeCache(next);
        })
        .catch(() => {
          // Badges are a convenience: stay quiet if counts can't load.
        });
    }
    window.addEventListener(UPDATE_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(UPDATE_EVENT, sync);
    };
  }, [enabled]);

  return enabled ? snapshot : null;
}
