import { NextResponse } from "next/server";
import { fetchCatalogSnapshot, upsertCatalogProduct, deactivateCatalogProduct } from "@/lib/platform/catalog-server";
import { requirePlatformAdmin } from "@/lib/platform/auth";
import type { ShopProduct } from "@/data/shop";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const snapshot = await fetchCatalogSnapshot();
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store" } });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to load catalog overrides." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await requirePlatformAdmin(request);
  if ("response" in auth) return auth.response;

  try {
    const body = (await request.json()) as { slug?: string; product?: ShopProduct };
    if (!body.slug?.trim() || !body.product?.name) {
      return NextResponse.json({ error: "Slug and product payload are required." }, { status: 400 });
    }

    await upsertCatalogProduct(body.slug.trim(), body.product, auth.user.id);
    // Make sure every product has a stock row (new products start at zero; change it in Inventory).
    await auth.serviceClient
      .from("inventory")
      .upsert({ slug: body.slug.trim(), on_hand: 0, unlimited: Boolean(body.product.digital) }, { onConflict: "slug", ignoreDuplicates: true });
    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to save catalog product." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requirePlatformAdmin(request);
  if ("response" in auth) return auth.response;

  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  if (!slug) {
    return NextResponse.json({ error: "Slug is required." }, { status: 400 });
  }

  try {
    await deactivateCatalogProduct(slug);
    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to remove catalog product." },
      { status: 500 },
    );
  }
}
