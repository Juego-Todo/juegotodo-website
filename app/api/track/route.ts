import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import {
  countryCode,
  detectDevice,
  isLikelyBot,
  manilaDay,
  normalizeTrackedPath,
  referrerHost,
} from "@/lib/analytics/page-view";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const done = () => new NextResponse(null, { status: 204 });

/**
 * Count one page view. Always answers 204 so it never affects the page.
 * The visitor code is a one-way hash of today's date, the network address and the browser,
 * with a server secret: it changes every day and can't be turned back into either.
 */
export async function POST(request: Request) {
  const userAgent = request.headers.get("user-agent");
  if (isLikelyBot(userAgent) || request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") {
    return done();
  }

  const body = (await request.json().catch(() => null)) as { path?: unknown; referrer?: unknown } | null;
  const path = normalizeTrackedPath(body?.path);
  if (!path) return done();

  const secret = process.env.ANALYTICS_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const service = createSupabaseServiceClient();
  if (!secret || !service) return done();

  const day = manilaDay();
  const address = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const visitor = createHmac("sha256", secret).update(`${day}|${address}|${userAgent}`).digest("hex").slice(0, 16);

  const { error } = await service.from("page_views").insert({
    day,
    path,
    referrer_host: referrerHost(body?.referrer, request.headers.get("host")),
    device: detectDevice(userAgent ?? ""),
    country: countryCode(request.headers.get("x-vercel-ip-country")),
    visitor,
  });
  if (error) console.error("track: page view not saved", error.message);

  return done();
}
