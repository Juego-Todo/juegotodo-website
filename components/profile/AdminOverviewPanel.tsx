"use client";

import {
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  CreditCard,
  FileBadge2,
  IdCard,
  Mail,
  Package,
  RefreshCw,
  ShoppingBag,
  Swords,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  buildOverviewTasks,
  describeAge,
  isOverviewSnapshot,
  splitOverviewTasks,
  type OverviewSnapshot,
  type OverviewTaskId,
} from "@/lib/admin/overview";
import { adminFetch } from "@/lib/auth/admin-fetch";
import { getAllStoredUsers } from "@/lib/auth/storage";
import { getAllOrders } from "@/lib/commerce/storage";
import { fetchAllLicenseApplications } from "@/lib/licenses/storage";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const CACHE_KEY = "juego-todo.admin.overview";

const TASK_ICONS: Record<OverviewTaskId, LucideIcon> = {
  "membership-payments": IdCard,
  "membership-reviews": ClipboardList,
  "license-reviews": FileBadge2,
  "orders-verify": CreditCard,
  "orders-ship": Package,
  inquiries: Mail,
  "fighter-claims": UserCheck,
};

function readCache(): OverviewSnapshot | null {
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(CACHE_KEY) ?? "null") as unknown;
    return isOverviewSnapshot(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCache(snapshot: OverviewSnapshot) {
  try {
    window.sessionStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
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
    totalMembers: users.length,
    newMembers30d: users.filter((user) => now - new Date(user.createdAt).getTime() <= 30 * 86_400_000).length,
    ordersThisMonth: orders.filter((order) => new Date(order.createdAt).getTime() >= monthStart).length,
    upcomingEvents: 0,
    nextEvent: null,
    fighters: 0,
    generatedAt: new Date().toISOString(),
  };
}

async function loadSnapshot(): Promise<OverviewSnapshot> {
  if (!isSupabaseConfigured()) return loadLocalSnapshot();
  const response = await adminFetch("/api/admin/overview");
  const payload = (await response.json().catch(() => ({}))) as { snapshot?: unknown; error?: string };
  if (!response.ok || !isOverviewSnapshot(payload.snapshot)) {
    throw new Error(payload.error || "Unable to load the overview.");
  }
  return payload.snapshot;
}

function formatEventDate(value: string | null) {
  if (!value) return "Date to be announced";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" });
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-4 px-4 py-4 sm:px-5" aria-hidden>
      <span className="h-10 w-10 shrink-0 animate-pulse rounded-2xl bg-white/[0.06]" />
      <span className="flex-1 space-y-2">
        <span className="block h-3.5 w-2/3 animate-pulse rounded-full bg-white/[0.07]" />
        <span className="block h-3 w-1/2 animate-pulse rounded-full bg-white/[0.04]" />
      </span>
    </div>
  );
}

function GlanceTile({
  icon: Icon,
  label,
  value,
  detail,
  href,
  loading,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  href: string;
  loading: boolean;
}) {
  return (
    <Link
      className="group flex min-h-[7.5rem] flex-col rounded-[1.25rem] border border-white/10 bg-white/[0.02] px-4 py-4 transition hover:border-white/20 hover:bg-white/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF1010] sm:px-5"
      href={href}
    >
      <span className="flex items-center justify-between gap-2 text-zinc-500">
        <span className="text-[0.62rem] font-black uppercase tracking-[0.16em]">{label}</span>
        <Icon aria-hidden size={16} />
      </span>
      {loading ? (
        <span aria-hidden className="mt-3 block h-7 w-16 animate-pulse rounded-lg bg-white/[0.07]" />
      ) : (
        <span className="mt-2 font-display text-3xl leading-none text-white">{value}</span>
      )}
      <span className="mt-auto pt-2 text-xs leading-5 text-zinc-400">{loading ? "\u00a0" : detail}</span>
    </Link>
  );
}

export function AdminOverviewPanel() {
  const [snapshot, setSnapshot] = useState<OverviewSnapshot | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [error, setError] = useState("");
  const [, setTick] = useState(0);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await loadSnapshot();
      setSnapshot(next);
      writeCache(next);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load the overview.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const cached = readCache();
      if (cached) setSnapshot(cached);
      void refresh();
    }, 0);
    const ticker = window.setInterval(() => setTick((value) => value + 1), 30_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(ticker);
    };
  }, [refresh]);

  const loading = snapshot === null;
  const { open, clear, openTotal } = splitOverviewTasks(snapshot ? buildOverviewTasks(snapshot) : []);

  const headline = loading
    ? "Checking what needs you…"
    : openTotal === 0
      ? "You're all caught up"
      : `${openTotal} ${openTotal === 1 ? "thing needs" : "things need"} your attention`;

  return (
    <section aria-labelledby="admin-overview-title" className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[0.62rem] font-black uppercase tracking-[0.18em] text-[#FF1010]">Today</p>
          <h2 className="mt-1 font-display text-3xl uppercase leading-none text-white sm:text-4xl" id="admin-overview-title">
            {headline}
          </h2>
        </div>
        <div className="flex items-center gap-3 text-xs text-zinc-500">
          <span aria-live="polite">{refreshing ? "Updating…" : snapshot ? describeAge(snapshot.generatedAt) : ""}</span>
          <button
            aria-label="Refresh overview"
            className="grid h-11 w-11 place-items-center rounded-full border border-white/10 text-zinc-300 transition hover:border-white/25 hover:text-white disabled:opacity-60"
            disabled={refreshing}
            onClick={() => void refresh()}
            type="button"
          >
            <RefreshCw aria-hidden className={refreshing ? "animate-spin" : ""} size={16} />
          </button>
        </div>
      </header>

      {error ? (
        <p className="rounded-[1.25rem] border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100" role="alert">
          {error} {snapshot ? "Showing the last numbers we had." : "Try refresh, or open a tab above."}
        </p>
      ) : null}

      <div>
        <h3 className="mb-3 text-[0.62rem] font-black uppercase tracking-[0.16em] text-zinc-500">Needs attention</h3>
        <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.02]">
          {loading ? (
            <div className="divide-y divide-white/[0.06]">
              <SkeletonRow />
              <SkeletonRow />
              <SkeletonRow />
            </div>
          ) : open.length === 0 ? (
            <div className="flex items-center gap-4 px-4 py-5 sm:px-5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                <Check aria-hidden size={18} />
              </span>
              <p className="text-sm text-zinc-300">
                Nothing is waiting on you. New applications, payments and messages will show up here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {open.map((task) => {
                const Icon = TASK_ICONS[task.id];
                return (
                  <li key={task.id}>
                    <Link
                      className="group flex min-h-[4.5rem] items-center gap-4 px-4 py-3 transition hover:bg-white/[0.04] focus-visible:bg-white/[0.05] focus-visible:outline-none sm:px-5"
                      href={task.href}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl border border-[#FF1010]/35 bg-[#FF1010]/15 text-[#FF4040]">
                        <Icon aria-hidden size={18} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[0.95rem] font-semibold text-white">{task.title}</span>
                        <span className="mt-0.5 block text-sm text-zinc-400">{task.detail}</span>
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="shrink-0 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white"
                        size={18}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {!loading && open.length > 0 && clear.length > 0 ? (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-zinc-500">
            <Check aria-hidden className="text-emerald-400" size={14} />
            <span className="text-zinc-400">All clear:</span>
            {clear.map((task) => task.name).join(" · ")}
          </p>
        ) : null}
      </div>

      <div>
        <h3 className="mb-3 text-[0.62rem] font-black uppercase tracking-[0.16em] text-zinc-500">At a glance</h3>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <GlanceTile
            detail={snapshot ? `${snapshot.newMembers30d} joined in the last 30 days` : ""}
            href="/profile?tab=members"
            icon={Users}
            label="Members"
            loading={loading}
            value={String(snapshot?.totalMembers ?? 0)}
          />
          <GlanceTile
            detail={
              snapshot?.nextEvent
                ? `Next: ${snapshot.nextEvent.title} · ${formatEventDate(snapshot.nextEvent.date)}`
                : "No upcoming events published"
            }
            href="/profile?tab=calendar"
            icon={CalendarDays}
            label="Upcoming events"
            loading={loading}
            value={String(snapshot?.upcomingEvents ?? 0)}
          />
          <GlanceTile
            detail="Shop and ticket orders since the 1st"
            href="/profile?tab=shop&view=orders"
            icon={ShoppingBag}
            label="Orders this month"
            loading={loading}
            value={String(snapshot?.ordersThisMonth ?? 0)}
          />
          <GlanceTile
            detail="Fighters on the public Latayanology search"
            href="/profile?tab=latayanology"
            icon={Swords}
            label="Fighters"
            loading={loading}
            value={String(snapshot?.fighters ?? 0)}
          />
        </div>
      </div>
    </section>
  );
}
