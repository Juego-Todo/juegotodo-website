"use client";

import {
  CheckCircle2,
  Package,
  PackageCheck,
  Search,
  Truck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getShopProduct } from "@/data/shop";
import { getLiveShopProduct } from "@/lib/commerce/catalog-store";
import { formatCurrency } from "@/lib/commerce/pricing";
import {
  approveOrderPayment,
  getAllOrders,
  rejectOrderPayment,
  updateOrderStatus,
} from "@/lib/commerce/storage";
import {
  orderStatusLabels,
  paymentMethodLabels,
  paymentStatusLabels,
  type Order,
  type OrderStatus,
} from "@/lib/commerce/types";

type OrderFilter = "needs_action" | "awaiting_payment" | "fulfilling" | "shipped" | "delivered" | "all";

const fulfillmentSteps: { status: OrderStatus; label: string; detail: string }[] = [
  { status: "payment_received", label: "Paid", detail: "Payment confirmed" },
  { status: "processing", label: "Processing", detail: "Being prepared" },
  { status: "packed", label: "Packed", detail: "Ready to ship" },
  { status: "shipped", label: "Shipped", detail: "On the way" },
  { status: "delivered", label: "Delivered", detail: "Completed" },
];

function resolveProduct(slug: string) {
  return getLiveShopProduct(slug) ?? getShopProduct(slug);
}

function isEventTicketOrder(order: Order) {
  return order.items.some((item) => Boolean(resolveProduct(item.productSlug)?.eventTicket));
}

function needsPaymentAction(order: Order) {
  return (
    order.status !== "cancelled" &&
    (order.payment.status === "pending" || order.payment.status === "awaiting_verification")
  );
}

/** Memberships and digital products: nothing to pack or ship. */
function isDigitalOrder(order: Order) {
  if (order.shippingAddress?.line1?.startsWith("Digital")) return true;
  return (
    order.items.length > 0 &&
    order.items.every((item) => item.productSlug === "juegotodo-pro" || Boolean(resolveProduct(item.productSlug)?.digital))
  );
}

function isFulfilling(order: Order) {
  return (
    order.payment.status === "approved" &&
    (order.status === "payment_received" ||
      order.status === "processing" ||
      order.status === "packed")
  );
}

function matchesFilter(order: Order, filter: OrderFilter) {
  switch (filter) {
    case "needs_action":
      return needsPaymentAction(order) || isFulfilling(order);
    case "awaiting_payment":
      return needsPaymentAction(order);
    case "fulfilling":
      return isFulfilling(order);
    case "shipped":
      return order.status === "shipped";
    case "delivered":
      return order.status === "delivered";
    default:
      return true;
  }
}

function statusTone(status: OrderStatus) {
  if (status === "delivered") return "text-emerald-300";
  if (status === "cancelled") return "text-red-300";
  if (status === "shipped") return "text-sky-300";
  if (status === "packed" || status === "processing") return "text-amber-200";
  return "text-white";
}

function formatAddress(order: Order) {
  const address = order.shippingAddress;
  if (!address) return "No shipping address";
  return [address.line1, address.line2, address.city, address.province, address.postalCode]
    .filter(Boolean)
    .join(", ");
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function nextFulfillmentAction(order: Order): { status: OrderStatus; label: string } | null {
  if (order.status === "cancelled" || order.status === "delivered") return null;
  if (needsPaymentAction(order)) return null;
  if (isDigitalOrder(order)) return { status: "delivered", label: "Mark complete" };
  if (order.status === "payment_received" || order.status === "pending") {
    return { status: "processing", label: "Start packing" };
  }
  if (order.status === "processing") return { status: "packed", label: "Mark packed" };
  if (order.status === "packed") return { status: "shipped", label: "Mark shipped" };
  if (order.status === "shipped") return { status: "delivered", label: "Mark delivered" };
  return null;
}

export function AdminStoreOrdersPanel({
  mode = "all",
  embedded = false,
}: {
  mode?: "all" | "tickets";
  embedded?: boolean;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<OrderFilter>("needs_action");
  const [query, setQuery] = useState("");
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Load via the browser Supabase session (same pattern as licenses/members).
  // Cookie-based /api/admin/* auth is flaky from the profile portal.
  const refreshOrders = useCallback(async () => {
    setError("");
    try {
      const nextOrders = await getAllOrders();
      setOrders(nextOrders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshOrders();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshOrders]);

  async function runOrderAction(orderId: string, action: () => Promise<void>) {
    setBusyId(orderId);
    setError("");
    try {
      await action();
      await refreshOrders();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update order.");
    } finally {
      setBusyId(null);
    }
  }

  async function approvePayment(orderId: string) {
    await runOrderAction(orderId, async () => {
      await approveOrderPayment(orderId);
    });
  }

  async function rejectPayment(orderId: string) {
    await runOrderAction(orderId, async () => {
      await rejectOrderPayment(orderId);
    });
  }

  async function setStatus(orderId: string, status: OrderStatus, trackingNumber?: string) {
    await runOrderAction(orderId, async () => {
      await updateOrderStatus(orderId, status, trackingNumber);
    });
  }

  const scopedOrders = useMemo(
    () => (mode === "tickets" ? orders.filter(isEventTicketOrder) : orders),
    [mode, orders],
  );

  const filteredOrders = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return scopedOrders.filter((order) => {
      if (!matchesFilter(order, filter)) return false;
      if (!normalized) return true;
      const haystack = [
        order.userName,
        order.userEmail,
        order.orderNumber,
        order.payment.referenceNumber,
        order.trackingNumber ?? "",
        ...order.items.map((item) => item.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [scopedOrders, filter, query]);

  const counts = useMemo(
    () => ({
      needs_action: scopedOrders.filter((order) => matchesFilter(order, "needs_action")).length,
      awaiting_payment: scopedOrders.filter((order) => matchesFilter(order, "awaiting_payment")).length,
      fulfilling: scopedOrders.filter((order) => matchesFilter(order, "fulfilling")).length,
      shipped: scopedOrders.filter((order) => matchesFilter(order, "shipped")).length,
      delivered: scopedOrders.filter((order) => matchesFilter(order, "delivered")).length,
      all: scopedOrders.length,
    }),
    [scopedOrders],
  );

  const title = mode === "tickets" ? "Event Tickets" : "Store Orders";
  const description =
    mode === "tickets"
      ? "Review ticket purchases from members, verify payment, and mark delivery complete."
      : "See every customer order, approve payment, and update fulfillment as items are packed and shipped.";

  const filters: { id: OrderFilter; label: string; count: number }[] = (
    mode === "tickets"
      ? [
          { id: "needs_action", label: "Needs action", count: counts.needs_action },
          { id: "awaiting_payment", label: "Awaiting payment", count: counts.awaiting_payment },
          { id: "delivered", label: "Issued", count: counts.delivered },
          { id: "all", label: "All", count: counts.all },
        ]
      : [
          { id: "needs_action", label: "Needs action", count: counts.needs_action },
          { id: "awaiting_payment", label: "Awaiting payment", count: counts.awaiting_payment },
          { id: "fulfilling", label: "Packing", count: counts.fulfilling },
          { id: "shipped", label: "Shipped", count: counts.shipped },
          { id: "delivered", label: "Delivered", count: counts.delivered },
          { id: "all", label: "All", count: counts.all },
        ]
  ) satisfies { id: OrderFilter; label: string; count: number }[];

  return (
    <div className="space-y-4">
      {!embedded ? (
        <div>
          <p className="text-[0.62rem] font-black uppercase tracking-[0.28em] text-red-300">Commerce</p>
          <h2 className="font-display mt-2 text-3xl uppercase text-white sm:text-4xl">{title}</h2>
          <p className="mt-2 max-w-3xl text-sm text-zinc-400">{description}</p>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-1 min-w-0 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            aria-label="Filter orders"
            className="inline-flex gap-1 rounded-full border border-white/10 bg-black/40 p-1"
            role="tablist"
          >
            {filters.map((item) => (
              <button
                aria-selected={filter === item.id}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[0.62rem] font-black uppercase tracking-[0.12em] transition ${
                  filter === item.id ? "bg-[#FF1010] text-white" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                }`}
                key={item.id}
                onClick={() => setFilter(item.id)}
                role="tab"
                type="button"
              >
                {item.label}
                <span
                  className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[0.6rem] tabular-nums ${
                    filter === item.id
                      ? "bg-white/20 text-white"
                      : item.id === "needs_action" && item.count > 0
                        ? "bg-[#FF1010]/20 text-[#FF6060]"
                        : "bg-white/[0.06] text-zinc-500"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
        <label className="relative block min-w-0 lg:ml-auto lg:w-80">
          <span className="sr-only">Search orders</span>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
            size={15}
            aria-hidden
          />
          <input
            className="min-h-11 w-full rounded-full border border-white/10 bg-black/40 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#FF1010]/60"
            onChange={(event) => setQuery(event.target.value)}
            placeholder={mode === "tickets" ? "Search name, email or reference" : "Search name, email, reference or product"}
            type="search"
            value={query}
          />
        </label>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-3" aria-hidden>
          <div className="h-24 animate-pulse rounded-[1.5rem] bg-white/[0.03]" />
          <div className="h-24 animate-pulse rounded-[1.5rem] bg-white/[0.02]" />
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="grid min-h-[14rem] place-items-center rounded-[1.5rem] border border-dashed border-white/10 px-5 text-center">
          <div>
            <p className="font-display text-2xl uppercase text-white">
              {scopedOrders.length === 0
                ? mode === "tickets"
                  ? "No ticket orders yet"
                  : "No orders yet"
                : query.trim()
                  ? "No matches"
                  : "Nothing here"}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {scopedOrders.length === 0
                ? "New orders show up here as soon as someone checks out."
                : query.trim()
                  ? "Try a different name, email or reference."
                  : "No orders are in this step right now."}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const next = nextFulfillmentAction(order);
            const tracking = trackingDraft[order.id] ?? order.trackingNumber ?? "";
            const busy = busyId === order.id;
            const digital = isDigitalOrder(order);
            const closed = order.status === "cancelled" || order.status === "delivered";

            return (
              <article className="rounded-[1.5rem] border border-white/10 bg-white/[0.02] p-5 sm:p-6" key={order.id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-black uppercase tracking-[0.18em] text-red-300">
                        {order.payment.referenceNumber}
                      </p>
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[0.55rem] font-black uppercase tracking-[0.12em] text-zinc-500">
                        {order.orderNumber}
                      </span>
                    </div>
                    <p className="mt-2 font-semibold text-white">{order.userName}</p>
                    <p className="text-sm text-zinc-400">{order.userEmail}</p>
                    <p className="mt-2 text-sm text-zinc-500">
                      {paymentMethodLabels[order.payment.method]} · {formatCurrency(order.total)} ·{" "}
                      {formatDate(order.createdAt)}
                    </p>
                  </div>

                  <div className="shrink-0 text-left lg:text-right">
                    <p className="text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500">Fulfillment</p>
                    <p className={`mt-1 text-lg font-semibold ${statusTone(order.status)}`}>
                      {orderStatusLabels[order.status]}
                    </p>
                    <p className="mt-1 text-xs text-amber-200/90">
                      Payment:{" "}
                      {order.payment.expiredAt
                        ? "Expired (not paid in 1 hour)"
                        : order.status === "cancelled" && order.payment.status !== "approved"
                          ? "Not paid"
                          : paymentStatusLabels[order.payment.status]}
                    </p>
                    {order.payment.lastFailure && order.payment.status !== "approved" ? (
                      <p className="mt-1 max-w-xs text-xs text-red-300 lg:ml-auto">
                        Last attempt failed: {order.payment.lastFailure.reason}
                      </p>
                    ) : null}
                    {order.shippingAddress?.id === "pickup" ? (
                      <p className="mt-1 text-xs text-zinc-400">Pickup order</p>
                    ) : null}
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-4 text-sm text-zinc-300">
                  {order.items.map((item) => (
                    <li className="flex justify-between gap-3" key={`${order.id}-${item.productSlug}-${item.name}`}>
                      <span>
                        {item.name} × {item.quantity}
                      </span>
                      <span className="shrink-0 text-zinc-500">{formatCurrency(item.lineTotal)}</span>
                    </li>
                  ))}
                </ul>

                {digital ? (
                  <p className="mt-4 rounded-2xl border border-white/5 bg-black/20 px-3 py-2.5 text-sm text-zinc-400">
                    Digital — nothing to ship.
                    {order.shippingAddress?.phone ? ` Phone: ${order.shippingAddress.phone}` : ""}
                  </p>
                ) : order.status !== "cancelled" ? (
                <div className="mt-4 grid gap-3 rounded-2xl border border-white/5 bg-black/20 p-3 text-sm text-zinc-400 sm:grid-cols-2">
                  <div>
                    <p className="text-[0.55rem] font-black uppercase tracking-[0.14em] text-zinc-600">Ship To</p>
                    <p className="mt-1 text-zinc-300">{order.shippingAddress?.fullName || order.userName}</p>
                    <p className="mt-0.5">{formatAddress(order)}</p>
                    {order.shippingAddress?.phone ? <p className="mt-0.5">{order.shippingAddress.phone}</p> : null}
                  </div>
                  <div>
                    <p className="text-[0.55rem] font-black uppercase tracking-[0.14em] text-zinc-600">Progress</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {fulfillmentSteps.map((step) => {
                        const reached =
                          fulfillmentSteps.findIndex((entry) => entry.status === order.status) >=
                          fulfillmentSteps.findIndex((entry) => entry.status === step.status);
                        const current = order.status === step.status;
                        return (
                          <span
                            className={`rounded-full px-2.5 py-1 text-[0.55rem] font-black uppercase tracking-[0.1em] ${
                              current
                                ? "bg-[#FF1010] text-white"
                                : reached
                                  ? "border border-emerald-500/30 text-emerald-300"
                                  : "border border-white/10 text-zinc-600"
                            }`}
                            key={step.status}
                            title={step.detail}
                          >
                            {step.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                ) : null}

                {closed ? null : (
                <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4">
                  {digital ? null : (
                  <label className="block max-w-md">
                    <span className="text-[0.55rem] font-black uppercase tracking-[0.14em] text-zinc-500">
                      Tracking number
                    </span>
                    <input
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none ring-red-500/30 placeholder:text-zinc-600 focus:ring-2"
                      onChange={(event) =>
                        setTrackingDraft((current) => ({ ...current, [order.id]: event.target.value }))
                      }
                      placeholder="Optional — add before marking shipped"
                      value={tracking}
                    />
                  </label>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {needsPaymentAction(order) ? (
                      <>
                        <button
                          className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em] text-white transition hover:bg-emerald-500 disabled:opacity-60"
                          disabled={busy}
                          onClick={() => void approvePayment(order.id)}
                          type="button"
                        >
                          <CheckCircle2 size={14} aria-hidden />
                          Approve payment
                        </button>
                        <button
                          className="inline-flex items-center gap-2 rounded-full border border-red-500/30 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em] text-red-300 transition hover:bg-red-500/10 disabled:opacity-60"
                          disabled={busy}
                          onClick={() => void rejectPayment(order.id)}
                          type="button"
                        >
                          <XCircle size={14} aria-hidden />
                          Reject payment
                        </button>
                      </>
                    ) : null}

                    {next ? (
                      <button
                        className="inline-flex items-center gap-2 rounded-full bg-[#FF1010] px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em] text-white transition hover:bg-[#ff2a2a] disabled:opacity-60"
                        disabled={busy}
                        onClick={() => void setStatus(order.id, next.status, tracking)}
                        type="button"
                      >
                        {next.status === "shipped" ? (
                          <Truck size={14} aria-hidden />
                        ) : next.status === "delivered" ? (
                          <PackageCheck size={14} aria-hidden />
                        ) : (
                          <Package size={14} aria-hidden />
                        )}
                        {next.label}
                      </button>
                    ) : null}

                    {order.status !== "cancelled" && order.status !== "delivered" ? (
                      <button
                        className="rounded-full border border-white/10 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em] text-zinc-400 transition hover:text-white disabled:opacity-60"
                        disabled={busy}
                        onClick={() => void setStatus(order.id, "cancelled", tracking)}
                        type="button"
                      >
                        Cancel order
                      </button>
                    ) : null}

                    {!digital && (order.status === "shipped" || order.trackingNumber) ? (
                      <button
                        className="rounded-full border border-white/10 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em] text-zinc-400 transition hover:text-white disabled:opacity-60"
                        disabled={busy || !tracking.trim()}
                        onClick={() => void setStatus(order.id, order.status, tracking)}
                        type="button"
                      >
                        Save tracking
                      </button>
                    ) : null}
                  </div>
                </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
