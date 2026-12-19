/**
 * Shop inventory rules shared by checkout, the shop pages and the admin Inventory view.
 * No app imports, so node:test can load it directly.
 */

export type InventoryLevel = {
  slug: string;
  onHand: number;
  unlimited: boolean;
  lowStockAt: number;
  updatedAt?: string;
};

export type StockStatus = "unlimited" | "in_stock" | "low" | "sold_out";

export const INVENTORY_REASONS = ["restock", "damaged", "correction"] as const;
export type InventoryReason = (typeof INVENTORY_REASONS)[number];

export const INVENTORY_REASON_LABELS: Record<string, string> = {
  initial: "Starting stock",
  restock: "Restock",
  sale: "Sold",
  cancelled: "Order cancelled",
  damaged: "Damaged or lost",
  correction: "Count correction",
};

export function stockStatus(level: Pick<InventoryLevel, "onHand" | "unlimited" | "lowStockAt"> | undefined): StockStatus {
  if (!level || level.unlimited) return "unlimited";
  if (level.onHand <= 0) return "sold_out";
  if (level.onHand <= level.lowStockAt) return "low";
  return "in_stock";
}

/** How many a shopper can still buy, or null when there is no limit. */
export function availableQuantity(level: InventoryLevel | undefined): number | null {
  if (!level || level.unlimited) return null;
  return Math.max(0, level.onHand);
}

type CartLine = { productSlug: string; quantity: number; name?: string };

/**
 * Lines asking for more than is in stock. Quantities of the same product are added up first,
 * so two lines of the same item can't slip past the limit together.
 */
export function stockShortfalls(lines: CartLine[], levels: Map<string, InventoryLevel>) {
  const wanted = new Map<string, { quantity: number; name: string }>();
  for (const line of lines) {
    const current = wanted.get(line.productSlug);
    wanted.set(line.productSlug, {
      quantity: (current?.quantity ?? 0) + Math.max(0, Math.floor(line.quantity)),
      name: current?.name ?? line.name ?? line.productSlug,
    });
  }

  const shortfalls: { slug: string; name: string; wanted: number; available: number }[] = [];
  for (const [slug, { quantity, name }] of wanted) {
    const available = availableQuantity(levels.get(slug));
    if (available !== null && quantity > available) {
      shortfalls.push({ slug, name, wanted: quantity, available });
    }
  }
  return shortfalls;
}

export function describeShortfall(shortfall: { name: string; available: number }) {
  return shortfall.available === 0
    ? `${shortfall.name} is sold out.`
    : `Only ${shortfall.available} ${shortfall.name} left. Lower the quantity to continue.`;
}

/** Parse an admin stock change. Returns an error message or the clean values. */
export function parseInventoryAdjustment(body: unknown):
  | { ok: true; slug: string; delta: number; reason: InventoryReason; note: string | null }
  | { ok: false; error: string } {
  const value = (body ?? {}) as Record<string, unknown>;
  const slug = typeof value.slug === "string" ? value.slug.trim() : "";
  if (!slug || slug.length > 120) return { ok: false, error: "Choose a product." };

  const delta = Number(value.delta);
  if (!Number.isInteger(delta) || delta === 0) return { ok: false, error: "Enter a whole number that isn’t zero." };
  if (Math.abs(delta) > 100_000) return { ok: false, error: "That change is too large." };

  const reason = value.reason as InventoryReason;
  if (!INVENTORY_REASONS.includes(reason)) return { ok: false, error: "Choose a reason." };
  if (reason === "restock" && delta < 0) return { ok: false, error: "A restock adds stock." };
  if (reason === "damaged" && delta > 0) return { ok: false, error: "Damaged or lost items remove stock." };

  const rawNote = typeof value.note === "string" ? value.note.trim() : "";
  if (rawNote.length > 300) return { ok: false, error: "Keep the note under 300 characters." };

  return { ok: true, slug, delta, reason, note: rawNote || null };
}
