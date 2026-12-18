import { NextResponse } from "next/server";
import { requireAdminServiceClient } from "@/lib/auth/admin-route";
import { loadOverviewSnapshot } from "@/lib/admin/overview-server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdminServiceClient(request);
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ snapshot: await loadOverviewSnapshot(auth.serviceClient) });
  } catch (caught) {
    return NextResponse.json(
      { error: caught instanceof Error ? caught.message : "Unable to load the overview." },
      { status: 500 },
    );
  }
}
