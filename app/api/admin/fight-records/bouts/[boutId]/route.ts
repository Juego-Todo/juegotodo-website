import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { isUuid, parseBoutEdit } from "@/lib/fight-records/admin-edit";
import { deleteAdminBout, updateAdminBout } from "@/lib/fight-records/admin-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ boutId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  const { boutId } = await context.params;
  if (!isUuid(boutId)) return NextResponse.json({ error: "Fight not found." }, { status: 404 });
  const parsed = parseBoutEdit(await request.json().catch(() => null), { requireOpponent: false });
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await updateAdminBout(auth.serviceClient, boutId, parsed.input);
    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json({ error: caught instanceof Error ? caught.message : "Unable to save fight." }, { status: 400 });
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  const { boutId } = await context.params;
  const fighterId = new URL(request.url).searchParams.get("fighterId");
  if (!isUuid(boutId) || !isUuid(fighterId)) return NextResponse.json({ error: "Fight not found." }, { status: 404 });
  try {
    await deleteAdminBout(auth.serviceClient, boutId, fighterId);
    return NextResponse.json({ ok: true });
  } catch (caught) {
    return NextResponse.json({ error: caught instanceof Error ? caught.message : "Unable to delete fight." }, { status: 400 });
  }
}
