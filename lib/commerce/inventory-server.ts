import type { SupabaseClient } from "@supabase/supabase-js";
import {
  describeShortfall,
  stockShortfalls,
  type InventoryLevel,
} from "@/lib/commerce/inventory";

type InventoryRow = {
  slug: string;
  on_hand: number;
  unlimited: boolean;
  low_stock_at: number;
  updated_at: string;
};

export function mapInventoryRow(row: InventoryRow): InventoryLevel {
  return {
    slug: row.slug,
    onHand: row.on_hand,
    unlimited: row.unlimited,
    lowStockAt: row.low_stock_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchInventoryLevels(client: SupabaseClient): Promise<Map<string, InventoryLevel>> {
  const { data, error } = await client.from("inventory").select("slug, on_hand, unlimited, low_stock_at, updated_at");
  if (error || !data) return new Map();
  return new Map((data as InventoryRow[]).map((row) => [row.slug, mapInventoryRow(row)]));
}

/** Null when everything in the cart is available, otherwise a message for the shopper. */
export async function checkCartStock(
  client: SupabaseClient,
  lines: { productSlug: string; quantity: number; name?: string }[],
): Promise<string | null> {
  const levels = await fetchInventoryLevels(client);
  const shortfalls = stockShortfalls(lines, levels);
  return shortfalls.length ? shortfalls.map(describeShortfall).join(" ") : null;
}

/**
 * Take a paid order's items out of stock. Runs once per order (the database keeps track),
 * and never blocks the payment itself: a failure is logged for follow-up.
 */
export async function commitOrderStock(client: SupabaseClient, orderId: string) {
  const { error } = await client.rpc("order_stock_commit", { p_order: orderId });
  if (error) console.error(`inventory: could not take stock for order ${orderId}`, error.message);
}

/** Put a cancelled order's items back, only if that order had taken stock. */
export async function releaseOrderStock(client: SupabaseClient, orderId: string) {
  const { error } = await client.rpc("order_stock_release", { p_order: orderId });
  if (error) console.error(`inventory: could not return stock for order ${orderId}`, error.message);
}
