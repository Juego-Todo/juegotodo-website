import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { parseInventoryAdjustment } from "@/lib/commerce/inventory";
import { mapInventoryRow } from "@/lib/commerce/inventory-server";

export const dynamic = "force-dynamic";

/** GET: every product's stock. With ?slug=, also that product's last 50 changes. */
export async function GET(request: Request) {
  const admin = await requireAdminServiceClient(request);
  if ("response" in admin) return admin.response;

  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  const { data, error } = await admin.serviceClient
    .from("inventory")
    .select("slug, on_hand, unlimited, low_stock_at, updated_at")
    .order("slug");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let history: unknown[] = [];
  if (slug) {
    const movements = await admin.serviceClient
      .from("inventory_movements")
      .select("id, delta, balance_after, reason, note, order_id, created_at, created_by")
      .eq("slug", slug)
      .order("created_at", { ascending: false })
      .limit(50);
    if (movements.error) return NextResponse.json({ error: movements.error.message }, { status: 500 });

    const actorIds = [...new Set((movements.data ?? []).map((row) => row.created_by).filter(Boolean))] as string[];
    const names = new Map<string, string>();
    if (actorIds.length) {
      const { data: people } = await admin.serviceClient.from("profiles").select("id, full_name").in("id", actorIds);
      for (const person of people ?? []) names.set(person.id, person.full_name ?? "");
    }
    history = (movements.data ?? []).map((row) => ({
      id: row.id,
      delta: row.delta,
      balanceAfter: row.balance_after,
      reason: row.reason,
      note: row.note,
      orderId: row.order_id,
      createdAt: row.created_at,
      by: row.created_by ? names.get(row.created_by) || "Admin" : null,
    }));
  }

  return NextResponse.json({ levels: (data ?? []).map(mapInventoryRow), history });
}

/** POST: change one product's stock with a reason (restock, damaged, correction). */
export async function POST(request: Request) {
  const admin = await requireAdminServiceClient(request);
  if ("response" in admin) return admin.response;

  const parsed = parseInventoryAdjustment(await request.json().catch(() => null));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  // Products added before stock tracking get a row on their first change.
  await admin.serviceClient
    .from("inventory")
    .upsert({ slug: parsed.slug, on_hand: 0, unlimited: false }, { onConflict: "slug", ignoreDuplicates: true });

  const { data, error } = await admin.serviceClient.rpc("inventory_adjust", {
    p_slug: parsed.slug,
    p_delta: parsed.delta,
    p_reason: parsed.reason,
    p_note: parsed.note,
    p_actor: admin.user.id,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (data === null) {
    return NextResponse.json({ error: "This product has unlimited stock." }, { status: 409 });
  }

  return NextResponse.json({ slug: parsed.slug, onHand: data });
}
