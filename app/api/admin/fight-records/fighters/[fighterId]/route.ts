import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { isUuid, parseFighterPatch } from "@/lib/fight-records/admin-edit";
import { getAdminFighterBouts, updateAdminFighter } from "@/lib/fight-records/admin-server";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ fighterId: string }> };

function failure(caught: unknown, fallback: string, status = 400) {
  return NextResponse.json({ error: caught instanceof Error ? caught.message : fallback }, { status });
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  const { fighterId } = await context.params;
  if (!isUuid(fighterId)) return NextResponse.json({ error: "Fighter not found." }, { status: 404 });
  try {
    return NextResponse.json({ bouts: await getAdminFighterBouts(auth.serviceClient, fighterId) });
  } catch (caught) {
    return failure(caught, "Unable to load fights.", 500);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  const { fighterId } = await context.params;
  if (!isUuid(fighterId)) return NextResponse.json({ error: "Fighter not found." }, { status: 404 });
  const parsed = parseFighterPatch(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await updateAdminFighter(auth.serviceClient, fighterId, parsed.patch);
    return NextResponse.json({ ok: true });
  } catch (caught) {
    return failure(caught, "Unable to save fighter.");
  }
}
