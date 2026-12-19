"use client";

import { ChevronDown, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ShopProduct } from "@/data/shop";
import { adminFetch } from "@/lib/auth/admin-fetch";
import { adjustInventory, getLiveShopProducts, subscribeCatalogChanges } from "@/lib/commerce/catalog-store";
import {
  INVENTORY_REASON_LABELS,
  stockStatus,
  type InventoryLevel,
  type InventoryReason,
  type StockStatus,
} from "@/lib/commerce/inventory";
import { shopCategoryLabels } from "@/lib/commerce/types";

type Filter = "low" | "sold_out" | "in_stock" | "all";

type HistoryEntry = {
  id: string;
  delta: number;
  balanceAfter: number;
  reason: string;
  note: string | null;
  orderId: string | null;
  createdAt: string;
  by: string | null;
};

type Row = { product: ShopProduct; level: InventoryLevel | undefined; status: StockStatus };

const STATUS_LABEL: Record<StockStatus, string> = {
  unlimited: "Unlimited",
  in_stock: "In stock",
  low: "Low",
  sold_out: "Sold out",
};

const STATUS_TONE: Record<StockStatus, string> = {
  unlimited: "text-zinc-500",
  in_stock: "text-white",
  low: "text-amber-200",
  sold_out: "text-[#FF6060]",
};

function formatWhen(value: string) {
  return new Date(value).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function AdjustForm({
  row,
  onDone,
}: {
  row: Row;
  onDone: (onHand: number) => void;
}) {
  const current = row.level?.onHand ?? 0;
  const [reason, setReason] = useState<InventoryReason>("restock");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const value = Number.parseInt(amount, 10);
  // Restock adds, damaged removes, correction sets the counted total.
  const delta = Number.isNaN(value) ? 0 : reason === "restock" ? value : reason === "damaged" ? -value : value - current;
  const after = Math.max(0, current + delta);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!delta) {
      setError(reason === "correction" ? "That’s already the current count." : "Enter how many.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const onHand = await adjustInventory({ slug: row.product.slug, delta, reason, note: note.trim() || undefined });
      setAmount("");
      setNote("");
      onDone(onHand);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn’t change the stock.");
    } finally {
      setSaving(false);
    }
  }

  const reasons: { id: InventoryReason; label: string; field: string }[] = [
    { id: "restock", label: "Restock", field: "How many arrived" },
    { id: "damaged", label: "Damaged or lost", field: "How many to remove" },
    { id: "correction", label: "Count correction", field: "Counted on the shelf" },
  ];
  const active = reasons.find((item) => item.id === reason)!;

  return (
    <form className="space-y-3" onSubmit={(event) => void save(event)}>
      <div aria-label="Reason" className="inline-flex flex-wrap gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1" role="radiogroup">
        {reasons.map((item) => (
          <button
            aria-checked={reason === item.id}
            className={`min-h-9 rounded-full px-3.5 text-[0.62rem] font-black uppercase tracking-[0.12em] transition ${
              reason === item.id ? "bg-white text-black" : "text-zinc-400 hover:text-white"
            }`}
            key={item.id}
            onClick={() => {
              setReason(item.id);
              setError("");
            }}
            role="radio"
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block sm:w-48">
          <span className="mb-1.5 block text-[0.58rem] font-black uppercase tracking-[0.14em] text-zinc-500">{active.field}</span>
          <input
            className="min-h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-white outline-none focus:border-[#FF1010]/60"
            inputMode="numeric"
            min={0}
            onChange={(event) => {
              setAmount(event.target.value.replace(/[^0-9]/g, ""));
              setError("");
            }}
            placeholder="0"
            value={amount}
          />
        </label>
        <label className="block min-w-0 flex-1">
          <span className="mb-1.5 block text-[0.58rem] font-black uppercase tracking-[0.14em] text-zinc-500">Note (optional)</span>
          <input
            className="min-h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-white outline-none focus:border-[#FF1010]/60"
            maxLength={300}
            onChange={(event) => setNote(event.target.value)}
            placeholder={reason === "restock" ? "Supplier or delivery" : "What happened"}
            value={note}
          />
        </label>
        <button
          className="min-h-11 shrink-0 rounded-full bg-[#FF1010] px-5 text-[0.62rem] font-black uppercase tracking-[0.14em] text-white transition hover:bg-[#ff2a2a] disabled:opacity-50"
          disabled={saving || !amount}
          type="submit"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        {amount && delta ? (
          <>
            {current} → <span className="font-bold text-white">{after}</span> ({delta > 0 ? `+${delta}` : delta})
          </>
        ) : (
          `Now ${current} in stock.`
        )}
      </p>
      {error ? (
        <p className="text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function History({ entries }: { entries: HistoryEntry[] | null }) {
  if (!entries) {
    return <div className="h-16 animate-pulse rounded-xl bg-white/[0.03]" />;
  }
  if (!entries.length) {
    return <p className="text-sm text-zinc-500">No changes yet.</p>;
  }
  return (
    <ul className="max-h-64 divide-y divide-white/5 overflow-y-auto pr-1 [scrollbar-width:thin]">
      {entries.map((entry) => (
        <li className="flex items-center justify-between gap-4 py-2.5 text-sm" key={entry.id}>
          <div className="min-w-0">
            <p className="text-zinc-200">
              {INVENTORY_REASON_LABELS[entry.reason] ?? entry.reason}
              {entry.note && entry.note !== INVENTORY_REASON_LABELS[entry.reason] ? (
                <span className="text-zinc-500"> · {entry.note}</span>
              ) : null}
            </p>
            <p className="text-xs text-zinc-500">
              {formatWhen(entry.createdAt)}
              {entry.by ? ` · ${entry.by}` : entry.orderId ? " · Order" : ""}
            </p>
          </div>
          <div className="shrink-0 text-right tabular-nums">
            <p className={entry.delta > 0 ? "font-bold text-emerald-300" : entry.delta < 0 ? "font-bold text-[#FF6060]" : "text-zinc-400"}>
              {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
            </p>
            <p className="text-xs text-zinc-500">{entry.balanceAfter} left</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AdminInventoryPanel() {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [levels, setLevels] = useState<Map<string, InventoryLevel> | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter | null>(null);
  const [query, setQuery] = useState("");
  const [openSlug, setOpenSlug] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, HistoryEntry[]>>({});

  const loadLevels = useCallback(async (slug?: string) => {
    try {
      const response = await adminFetch(`/api/admin/inventory${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`);
      const payload = (await response.json().catch(() => ({}))) as {
        levels?: InventoryLevel[];
        history?: HistoryEntry[];
        error?: string;
      };
      if (!response.ok || !payload.levels) throw new Error(payload.error || "Couldn’t load stock.");
      setLevels(new Map(payload.levels.map((level) => [level.slug, level])));
      if (slug) setHistory((current) => ({ ...current, [slug]: payload.history ?? [] }));
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Couldn’t load stock.");
    }
  }, []);

  useEffect(() => {
    const refresh = () => setProducts(getLiveShopProducts());
    const timer = window.setTimeout(() => {
      refresh();
      void loadLevels();
    }, 0);
    const unsubscribe = subscribeCatalogChanges(refresh);
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [loadLevels]);

  const rows = useMemo<Row[]>(() => {
    return products
      .map((product) => {
        const level = levels?.get(product.slug);
        const status: StockStatus = product.digital
          ? "unlimited"
          : stockStatus(level ?? { onHand: 0, unlimited: false, lowStockAt: 5 });
        return { product, level, status };
      })
      .sort((a, b) => (a.level?.onHand ?? Infinity) - (b.level?.onHand ?? Infinity) || a.product.name.localeCompare(b.product.name));
  }, [products, levels]);

  const counts = useMemo(
    () => ({
      low: rows.filter((row) => row.status === "low").length,
      sold_out: rows.filter((row) => row.status === "sold_out").length,
      in_stock: rows.filter((row) => row.status === "in_stock").length,
      all: rows.length,
    }),
    [rows],
  );

  // Open on whatever needs attention; the admin's own choice wins after that.
  const activeFilter: Filter = filter ?? (counts.sold_out ? "sold_out" : counts.low ? "low" : "all");

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (activeFilter !== "all" && row.status !== activeFilter) return false;
      if (!normalized) return true;
      return `${row.product.name} ${row.product.slug}`.toLowerCase().includes(normalized);
    });
  }, [rows, activeFilter, query]);

  function toggle(slug: string) {
    if (openSlug === slug) {
      setOpenSlug(null);
      return;
    }
    setOpenSlug(slug);
    void loadLevels(slug);
  }

  const filters: { id: Filter; label: string; urgent?: boolean }[] = [
    { id: "sold_out", label: "Sold out", urgent: true },
    { id: "low", label: "Low", urgent: true },
    { id: "in_stock", label: "In stock" },
    { id: "all", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div aria-label="Filter stock" className="inline-flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1" role="tablist">
            {filters.map((item) => {
              const count = counts[item.id];
              const selected = activeFilter === item.id;
              return (
                <button
                  aria-selected={selected}
                  className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[0.62rem] font-black uppercase tracking-[0.12em] transition ${
                    selected ? "bg-[#FF1010] text-white" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                  }`}
                  key={item.id}
                  onClick={() => setFilter(item.id)}
                  role="tab"
                  type="button"
                >
                  {item.label}
                  <span
                    className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[0.6rem] tabular-nums ${
                      selected
                        ? "bg-white/20 text-white"
                        : item.urgent && count > 0
                          ? "bg-[#FF1010]/20 text-[#FF6060]"
                          : "bg-white/[0.06] text-zinc-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <label className="relative block min-w-0 lg:ml-auto lg:w-72">
          <span className="sr-only">Search products</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={15} />
          <input
            className="min-h-11 w-full rounded-full border border-white/10 bg-black/40 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#FF1010]/60"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products"
            type="search"
            value={query}
          />
        </label>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100" role="alert">
          <p className="font-bold">Couldn’t load stock.</p>
          <p className="mt-1 text-red-100/80">{error}</p>
          <button
            className="mt-3 rounded-full border border-red-300/30 px-4 py-2 text-[0.62rem] font-black uppercase tracking-[0.14em]"
            onClick={() => void loadLevels()}
            type="button"
          >
            Try again
          </button>
        </div>
      ) : !levels ? (
        <div aria-busy className="space-y-2">
          {[0, 1, 2, 3].map((key) => (
            <div className="h-16 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]" key={key} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-[1.75rem] border border-white/10 px-5 py-12 text-center">
          <p className="font-bold text-white">
            {query.trim() ? "No matches" : activeFilter === "sold_out" ? "Nothing sold out" : activeFilter === "low" ? "Nothing running low" : "Nothing here"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {query.trim() ? "Try a different product name." : "Products show up here when their stock changes."}
          </p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.02]">
          {visible.map((row) => {
            const open = openSlug === row.product.slug;
            const tracked = row.status !== "unlimited";
            return (
              <li className="border-b border-white/5 last:border-b-0" key={row.product.slug}>
                <button
                  aria-expanded={tracked ? open : undefined}
                  className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left transition hover:bg-white/[0.03] disabled:cursor-default disabled:hover:bg-transparent sm:px-5"
                  disabled={!tracked}
                  onClick={() => toggle(row.product.slug)}
                  type="button"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-white">{row.product.name}</p>
                    <p className="truncate text-xs text-zinc-500">{shopCategoryLabels[row.product.category] ?? row.product.category}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`font-display text-2xl leading-none tabular-nums ${STATUS_TONE[row.status]}`}>
                      {tracked ? (row.level?.onHand ?? 0) : "∞"}
                    </p>
                    <p className={`mt-1 text-[0.58rem] font-black uppercase tracking-[0.14em] ${row.status === "in_stock" ? "text-zinc-500" : STATUS_TONE[row.status]}`}>
                      {STATUS_LABEL[row.status]}
                    </p>
                  </div>
                  {tracked ? (
                    <ChevronDown
                      aria-hidden
                      className={`shrink-0 text-zinc-500 transition ${open ? "rotate-180" : ""}`}
                      size={18}
                    />
                  ) : (
                    <span className="w-[18px] shrink-0" />
                  )}
                </button>
                {open ? (
                  <div className="grid gap-6 border-t border-white/5 bg-black/20 px-4 py-5 sm:px-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
                    <AdjustForm
                      onDone={() => void loadLevels(row.product.slug)}
                      row={row}
                    />
                    <div>
                      <p className="mb-2 text-[0.58rem] font-black uppercase tracking-[0.14em] text-zinc-500">History</p>
                      <History entries={history[row.product.slug] ?? null} />
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
