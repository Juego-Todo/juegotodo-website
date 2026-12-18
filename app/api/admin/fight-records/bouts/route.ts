import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { parseBoutEdit, parseNewEvent } from "@/lib/fight-records/admin-edit";
import { createAdminBout } from "@/lib/fight-records/admin-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const parsed = parseBoutEdit(body, { requireOpponent: true });
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const newEvent = parseNewEvent(body?.newEvent);
  if (newEvent && "error" in newEvent) return NextResponse.json({ error: newEvent.error }, { status: 400 });
  try {
    const boutId = await createAdminBout(auth.serviceClient, parsed.input, newEvent);
    return NextResponse.json({ ok: true, boutId });
  } catch (caught) {
    return NextResponse.json({ error: caught instanceof Error ? caught.message : "Unable to add fight." }, { status: 400 });
  }
}
