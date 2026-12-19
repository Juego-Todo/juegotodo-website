import type { ShopProduct } from "@/data/shop";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type CatalogStockEntry = { onHand: number; unlimited: boolean; lowStockAt: number };

export type CatalogSnapshot = {
  /** Saved product details, by slug (new products and edits to built-in ones). */
  products: Record<string, ShopProduct>;
  /** Products an admin took out of the shop. */
  removed: string[];
  /** Live stock, by slug. */
  stock: Record<string, CatalogStockEntry>;
};

/** Everything the public shop needs on top of the built-in product list, in one round trip. */
export async function fetchCatalogSnapshot(): Promise<CatalogSnapshot> {
  const empty: CatalogSnapshot = { products: {}, removed: [], stock: {} };
  if (!isSupabaseConfigured()) return empty;
  const service = createSupabaseServiceClient();
  if (!service) return empty;

  const [catalog, inventory] = await Promise.all([
    service.from("shop_catalog_products").select("slug, payload, active"),
    service.from("inventory").select("slug, on_hand, unlimited, low_stock_at"),
  ]);

  const snapshot: CatalogSnapshot = { products: {}, removed: [], stock: {} };
  for (const row of catalog.data ?? []) {
    if (row.active) snapshot.products[row.slug] = row.payload as ShopProduct;
    else snapshot.removed.push(row.slug);
  }
  for (const row of inventory.data ?? []) {
    snapshot.stock[row.slug] = { onHand: row.on_hand, unlimited: row.unlimited, lowStockAt: row.low_stock_at };
  }
  return snapshot;
}

export async function fetchRemovedCatalogSlugs(): Promise<string[]> {
  if (!isSupabaseConfigured()) return [];
  const service = createSupabaseServiceClient();
  if (!service) return [];
  const { data } = await service.from("shop_catalog_products").select("slug").eq("active", false);
  return (data ?? []).map((row) => row.slug as string);
}

export async function fetchCatalogOverrides(): Promise<Record<string, ShopProduct>> {
  if (!isSupabaseConfigured()) return {};
  const service = createSupabaseServiceClient();
  if (!service) return {};

  const { data, error } = await service.from("shop_catalog_products").select("slug, payload").eq("active", true);
  if (error || !data) return {};

  const map: Record<string, ShopProduct> = {};
  for (const row of data) {
    map[row.slug] = row.payload as ShopProduct;
  }
  return map;
}

export async function upsertCatalogProduct(slug: string, product: ShopProduct, updatedBy?: string) {
  const service = createSupabaseServiceClient();
  if (!service) throw new Error("Catalog sync requires Supabase.");

  const { error } = await service.from("shop_catalog_products").upsert(
    {
      slug,
      payload: product,
      active: true,
      updated_by: updatedBy ?? null,
    },
    { onConflict: "slug" },
  );

  if (error) throw new Error(error.message);
}

export async function deactivateCatalogProduct(slug: string) {
  const service = createSupabaseServiceClient();
  if (!service) throw new Error("Catalog sync requires Supabase.");
  const { error } = await service.from("shop_catalog_products").update({ active: false }).eq("slug", slug);
  if (error) throw new Error(error.message);
}
