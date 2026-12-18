import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { listAdminFighters } from "@/lib/fight-records/admin-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json(await listAdminFighters(auth.serviceClient));
  } catch (caught) {
    return NextResponse.json({ error: caught instanceof Error ? caught.message : "Unable to load fighters." }, { status: 500 });
  }
}
