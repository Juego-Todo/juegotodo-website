import { productHasPhoto, shopProducts, type ProductVariantGroup, type ShopProduct } from "@/data/shop";
import type { ShopCategory } from "@/lib/commerce/types";

function formatCatalogPrice(amount: number) {
  return `₱${amount.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

export const CATALOG_STORAGE_KEY = "juego-todo.shop.catalog-state";
export const CATALOG_CHANGED_EVENT = "juego-todo:catalog-changed";

export type CatalogProductInput = {
  slug?: string;
  name: string;
  category: ShopCategory;
  priceAmount: number;
  stock: number;
  description: string;
  summary: string;
  imageSrc?: string;
  badge?: string;
  digital?: boolean;
  searchTags?: string[];
  competitionUse?: string;
  features?: string[];
  specs?: { label: string; value: string }[];
  variantGroups?: ProductVariantGroup[];
};

export type CatalogState = {
  customProducts: ShopProduct[];
  overrides: Record<string, Partial<ShopProduct>>;
  removedSlugs: string[];
  updatedAt: string;
};

export function emptyCatalogState(): CatalogState {
  return {
    customProducts: [],
    overrides: {},
    removedSlugs: [],
    updatedAt: new Date(0).toISOString(),
  };
}

export function slugifyProductName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function readLocalCatalogState(): CatalogState {
  if (typeof window === "undefined") {
    return emptyCatalogState();
  }

  try {
    const raw = window.localStorage.getItem(CATALOG_STORAGE_KEY);
    if (!raw) {
      return emptyCatalogState();
    }
    const parsed = JSON.parse(raw) as CatalogState;
    return {
      customProducts: Array.isArray(parsed.customProducts) ? parsed.customProducts : [],
      overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
      removedSlugs: Array.isArray(parsed.removedSlugs) ? parsed.removedSlugs : [],
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return emptyCatalogState();
  }
}

function writeLocalCatalogState(state: CatalogState) {
  if (typeof window === "undefined") {
    return;
  }

  const next = { ...state, updatedAt: new Date().toISOString() };
  window.localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT));
}

export const CATALOG_SYNC_EVENT = "juego-todo:catalog-sync";
const REMOTE_CACHE_KEY = "juego-todo.shop.catalog-remote";

/** What the database says, on top of the built-in product list. Shared by every visitor. */
type RemoteCatalog = {
  products: Record<string, ShopProduct>;
  removed: string[];
  stock: Record<string, { onHand: number; unlimited: boolean; lowStockAt: number }>;
};

let remoteCatalog: RemoteCatalog | null = null;
let remoteRequest: Promise<void> | null = null;

function isRemoteCatalog(value: unknown): value is RemoteCatalog {
  const candidate = value as RemoteCatalog | null;
  return Boolean(
    candidate &&
      typeof candidate.products === "object" &&
      Array.isArray(candidate.removed) &&
      typeof candidate.stock === "object",
  );
}

function readRemoteCache(): RemoteCatalog | null {
  if (remoteCatalog || typeof window === "undefined") return remoteCatalog;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(REMOTE_CACHE_KEY) ?? "null") as unknown;
    remoteCatalog = isRemoteCatalog(parsed) ? parsed : null;
  } catch {
    remoteCatalog = null;
  }
  return remoteCatalog;
}

function storeRemote(next: RemoteCatalog) {
  remoteCatalog = next;
  try {
    window.sessionStorage.setItem(REMOTE_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Storage full or blocked: the in-memory copy still works.
  }
  window.dispatchEvent(new CustomEvent(CATALOG_CHANGED_EVENT));
}

/** Load saved product changes and live stock. Runs once per page load unless forced. */
export function loadRemoteCatalog(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (remoteRequest && !force) return remoteRequest;
  remoteRequest = fetch("/api/catalog/overrides", { cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((payload: unknown) => {
      if (isRemoteCatalog(payload)) storeRemote(payload);
    })
    .catch(() => undefined);
  return remoteRequest;
}

function reportSync(ok: boolean, message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CATALOG_SYNC_EVENT, { detail: { ok, message } }));
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  return payload.error || fallback;
}

/** After the database has a change, this browser no longer needs its own pending copy. */
function clearLocalPending(slug: string) {
  const state = readLocalCatalogState();
  delete state.overrides[slug];
  state.customProducts = state.customProducts.filter((product) => product.slug !== slug);
  state.removedSlugs = state.removedSlugs.filter((value) => value !== slug);
  writeLocalCatalogState(state);
}

function queueCatalogRemoteUpsert(product: ShopProduct) {
  if (typeof window === "undefined") return;

  void (async () => {
    const { adminFetch } = await import("@/lib/auth/admin-fetch");
    const response = await adminFetch("/api/catalog/overrides", {
      method: "POST",
      body: JSON.stringify({ slug: product.slug, product }),
    });
    if (!response.ok) {
      reportSync(false, await readError(response, "Couldn’t save the product. Your change is only on this device."));
      return;
    }
    const current = readRemoteCache() ?? { products: {}, removed: [], stock: {} };
    storeRemote({
      ...current,
      products: { ...current.products, [product.slug]: product },
      removed: current.removed.filter((slug) => slug !== product.slug),
      stock: current.stock[product.slug]
        ? current.stock
        : { ...current.stock, [product.slug]: { onHand: 0, unlimited: Boolean(product.digital), lowStockAt: 5 } },
    });
    clearLocalPending(product.slug);
    reportSync(true, "Saved. The shop is updated.");
  })().catch(() => reportSync(false, "Couldn’t reach the server. Your change is only on this device."));
}

function queueCatalogRemoteDeactivate(slug: string) {
  if (typeof window === "undefined") return;

  void (async () => {
    const { adminFetch } = await import("@/lib/auth/admin-fetch");
    const response = await adminFetch(`/api/catalog/overrides?slug=${encodeURIComponent(slug)}`, { method: "DELETE" });
    if (!response.ok) {
      reportSync(false, await readError(response, "Couldn’t remove the product from the shop."));
      return;
    }
    const current = readRemoteCache() ?? { products: {}, removed: [], stock: {} };
    const products = { ...current.products };
    delete products[slug];
    storeRemote({ ...current, products, removed: [...new Set([...current.removed, slug])] });
    clearLocalPending(slug);
    reportSync(true, "Removed from the shop.");
  })().catch(() => reportSync(false, "Couldn’t reach the server."));
}

/** Change a product's stock with a reason. Resolves with the new count. */
export async function adjustInventory(input: {
  slug: string;
  delta: number;
  reason: "restock" | "damaged" | "correction";
  note?: string;
}): Promise<number> {
  const { adminFetch } = await import("@/lib/auth/admin-fetch");
  const response = await adminFetch("/api/admin/inventory", { method: "POST", body: JSON.stringify(input) });
  if (!response.ok) throw new Error(await readError(response, "Couldn’t change the stock."));
  const payload = (await response.json()) as { onHand: number };
  const current = readRemoteCache() ?? { products: {}, removed: [], stock: {} };
  const previous = current.stock[input.slug];
  storeRemote({
    ...current,
    stock: {
      ...current.stock,
      [input.slug]: { onHand: payload.onHand, unlimited: false, lowStockAt: previous?.lowStockAt ?? 5 },
    },
  });
  return payload.onHand;
}

/** Live stock for one product, or undefined before stock has loaded. */
export function getLiveStock(slug: string) {
  return readRemoteCache()?.stock[slug];
}

function applyOverride(product: ShopProduct, override?: Partial<ShopProduct>): ShopProduct {
  if (!override) {
    return product;
  }

  const merged = { ...product, ...override };
  if (typeof override.priceAmount === "number") {
    merged.price = formatCatalogPrice(override.priceAmount);
    merged.priceAmount = override.priceAmount;
  }
  return merged;
}

export function mergeCatalogState(base: ShopProduct[], state: CatalogState): ShopProduct[] {
  const removed = new Set(state.removedSlugs);
  const baseProducts = base
    .filter((product) => !removed.has(product.slug))
    .map((product) => applyOverride(product, state.overrides[product.slug]));

  const customProducts = state.customProducts
    .filter((product) => !removed.has(product.slug))
    .map((product) => applyOverride(product, state.overrides[product.slug]));

  const bySlug = new Map<string, ShopProduct>();
  for (const product of [...baseProducts, ...customProducts]) {
    bySlug.set(product.slug, product);
  }
  return Array.from(bySlug.values());
}

export function getCatalogState(): CatalogState {
  return readLocalCatalogState();
}

function applyRemoteCatalog(base: ShopProduct[], remote: RemoteCatalog | null): ShopProduct[] {
  if (!remote) return base;
  const removed = new Set(remote.removed);
  const bySlug = new Map(base.filter((product) => !removed.has(product.slug)).map((product) => [product.slug, product]));
  for (const [slug, product] of Object.entries(remote.products)) {
    bySlug.set(slug, { ...bySlug.get(slug), ...product, slug });
  }
  return Array.from(bySlug.values());
}

function applyLiveStock(products: ShopProduct[], remote: RemoteCatalog | null): ShopProduct[] {
  if (!remote) return products;
  return products.map((product) => {
    const level = remote.stock[product.slug];
    return level && !level.unlimited ? { ...product, stock: Math.max(0, level.onHand) } : product;
  });
}

export function getLiveShopProducts(): ShopProduct[] {
  const remote = readRemoteCache();
  // Built-in list, then saved changes, then this device's unsaved edits, then live stock (stock is never edited locally).
  return applyLiveStock(mergeCatalogState(applyRemoteCatalog(shopProducts, remote), getCatalogState()), remote);
}

/** Public shop catalog — hides products that would render placeholder visuals. */
export function getPublicShopProducts(): ShopProduct[] {
  return getLiveShopProducts().filter(productHasPhoto);
}

export function getLiveShopProduct(slug: string): ShopProduct | undefined {
  return getLiveShopProducts().find((product) => product.slug === slug);
}

export function isCustomCatalogProduct(slug: string): boolean {
  return getCatalogState().customProducts.some((product) => product.slug === slug);
}

function buildProductFromInput(input: CatalogProductInput, existingSlug?: string): ShopProduct {
  const slug = existingSlug || input.slug || slugifyProductName(input.name) || `product-${Date.now()}`;
  const priceAmount = Math.max(0, Math.round(input.priceAmount));

  return {
    slug,
    name: input.name.trim(),
    category: input.category,
    price: formatCatalogPrice(priceAmount),
    priceAmount,
    description: input.description.trim() || input.name.trim(),
    summary: input.summary.trim() || input.description.trim() || input.name.trim(),
    features: input.features?.length ? input.features : ["Official Juego Todo product"],
    specs: input.specs?.length
      ? input.specs
      : [
          { label: "Category", value: input.category },
          { label: "Stock", value: String(Math.max(0, Math.round(input.stock))) },
        ],
    competitionUse: input.competitionUse?.trim() || "Available through the official Juego Todo shop.",
    tone: "from-zinc-900 via-red-950 to-black",
    badge: input.badge?.trim() || undefined,
    digital: Boolean(input.digital),
    stock: Math.max(0, Math.round(input.stock)),
    searchTags: input.searchTags?.length
      ? input.searchTags.map((tag) => tag.trim()).filter(Boolean)
      : [input.name.trim().toLowerCase(), input.category],
    imageSrc: input.imageSrc?.trim() || undefined,
    variantGroups: sanitizeVariantGroups(input.variantGroups),
  };
}

function sanitizeVariantGroups(groups?: ProductVariantGroup[]): ProductVariantGroup[] | undefined {
  if (!groups?.length) {
    return undefined;
  }

  const cleaned = groups
    .map((group) => ({
      id: group.id || slugifyProductName(group.label) || `option-${Date.now()}`,
      label: group.label.trim(),
      options: group.options
        .map((option) => ({
          id: option.id || slugifyProductName(option.label) || `value-${Date.now()}`,
          label: option.label.trim(),
          imageSrc: option.imageSrc?.trim() || undefined,
          priceAmount:
            typeof option.priceAmount === "number" && option.priceAmount > 0
              ? Math.round(option.priceAmount)
              : undefined,
        }))
        .filter((option) => Boolean(option.label)),
    }))
    .filter((group) => Boolean(group.label) && group.options.length > 0);

  return cleaned.length > 0 ? cleaned : undefined;
}

export function upsertCatalogProduct(input: CatalogProductInput, slug?: string): ShopProduct {
  const state = getCatalogState();
  const targetSlug = slug || input.slug || slugifyProductName(input.name);
  const existingLive = mergeCatalogState(shopProducts, state).find((product) => product.slug === targetSlug);
  const nextProduct = buildProductFromInput(
    {
      ...input,
      slug: targetSlug,
      features: input.features ?? existingLive?.features,
      specs: input.specs ?? existingLive?.specs,
      competitionUse: input.competitionUse ?? existingLive?.competitionUse,
      variantGroups: input.variantGroups ?? existingLive?.variantGroups,
    },
    targetSlug,
  );

  const isBase = shopProducts.some((product) => product.slug === targetSlug);
  const customIndex = state.customProducts.findIndex((product) => product.slug === targetSlug);

  if (isBase) {
    state.overrides[targetSlug] = {
      name: nextProduct.name,
      category: nextProduct.category,
      price: nextProduct.price,
      priceAmount: nextProduct.priceAmount,
      stock: nextProduct.stock,
      description: nextProduct.description,
      summary: nextProduct.summary,
      imageSrc: nextProduct.imageSrc,
      badge: nextProduct.badge,
      digital: nextProduct.digital,
      searchTags: nextProduct.searchTags,
      competitionUse: nextProduct.competitionUse,
      features: nextProduct.features,
      specs: nextProduct.specs,
      // Empty array (not undefined) so clearing variants on a base product persists through JSON storage.
      variantGroups: nextProduct.variantGroups ?? [],
    };
    state.removedSlugs = state.removedSlugs.filter((value) => value !== targetSlug);
  } else if (customIndex >= 0) {
    state.customProducts[customIndex] = nextProduct;
    delete state.overrides[targetSlug];
    state.removedSlugs = state.removedSlugs.filter((value) => value !== targetSlug);
  } else {
    let uniqueSlug = nextProduct.slug;
    let suffix = 2;
    const existingSlugs = new Set(mergeCatalogState(shopProducts, state).map((product) => product.slug));
    while (existingSlugs.has(uniqueSlug)) {
      uniqueSlug = `${nextProduct.slug}-${suffix}`;
      suffix += 1;
    }
    state.customProducts.push({ ...nextProduct, slug: uniqueSlug });
    nextProduct.slug = uniqueSlug;
  }

  writeLocalCatalogState(state);
  const saved = getLiveShopProduct(nextProduct.slug) ?? nextProduct;
  queueCatalogRemoteUpsert(saved);
  return saved;
}

export function removeCatalogProduct(slug: string) {
  const state = getCatalogState();
  const customIndex = state.customProducts.findIndex((product) => product.slug === slug);

  if (customIndex >= 0) {
    state.customProducts.splice(customIndex, 1);
  } else if (!state.removedSlugs.includes(slug)) {
    state.removedSlugs.push(slug);
  }

  delete state.overrides[slug];
  writeLocalCatalogState(state);
  queueCatalogRemoteDeactivate(slug);
}

export function restoreCatalogProduct(slug: string) {
  const state = getCatalogState();
  state.removedSlugs = state.removedSlugs.filter((value) => value !== slug);
  writeLocalCatalogState(state);
  const product = shopProducts.find((item) => item.slug === slug);
  if (product) queueCatalogRemoteUpsert(applyOverride(product, state.overrides[slug]));
}

export function resetCatalogState() {
  writeLocalCatalogState(emptyCatalogState());
}

export function subscribeCatalogChanges(onChange: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const handler = () => onChange();
  void loadRemoteCatalog();
  window.addEventListener(CATALOG_CHANGED_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CATALOG_CHANGED_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
