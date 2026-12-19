import type { SupabaseClient } from "@supabase/supabase-js";
import type { OverviewSnapshot } from "@/lib/admin/overview";

const MEMBER_PROGRAM = "jt1_member";

type CountResult = { count: number | null; error: { message: string } | null };

function countOf(result: CountResult, label: string) {
  if (result.error) {
    console.error(`[admin-overview] ${label} count failed:`, result.error.message);
    return 0;
  }
  return result.count ?? 0;
}

/** Every Overview number in one round of parallel count queries. */
export async function loadOverviewSnapshot(client: SupabaseClient): Promise<OverviewSnapshot> {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const head = { count: "exact" as const, head: true };

  const [
    membershipPayments,
    membershipReviews,
    licenseReviews,
    ordersToVerify,
    ordersToShip,
    newInquiries,
    fighterClaims,
    totalMembers,
    newMembers,
    ordersThisMonth,
    upcomingEvents,
    fighters,
    inventory,
    nextEvent,
  ] = await Promise.all([
    client
      .from("license_applications")
      .select("id", head)
      .eq("application_program", MEMBER_PROGRAM)
      .eq("application_status", "PAYMENT_VERIFICATION"),
    client
      .from("license_applications")
      .select("id", head)
      .eq("application_program", MEMBER_PROGRAM)
      .in("application_status", ["SUBMITTED", "DOCUMENT_REVIEW", "ACTION_REQUIRED"]),
    client
      .from("license_applications")
      .select("id", head)
      .in("status", ["pending", "needs_info"])
      .or(`application_program.is.null,application_program.neq.${MEMBER_PROGRAM}`),
    client.from("orders").select("id", head).eq("payment->>status", "awaiting_verification").neq("status", "cancelled"),
    client.from("orders").select("id", head).in("status", ["payment_received", "processing", "packed"]),
    client.from("inquiries").select("id", head).eq("status", "new"),
    client.from("fighter_claims").select("id", head).eq("status", "pending"),
    client.from("profiles").select("id", head),
    client.from("profiles").select("id", head).gte("created_at", thirtyDaysAgo),
    client.from("orders").select("id", head).gte("created_at", monthStart).neq("status", "cancelled"),
    client.from("calendar_events").select("id", head).eq("published", true).gte("event_date", today),
    client.from("fighters").select("id", head),
    client.from("inventory").select("on_hand, low_stock_at").eq("unlimited", false),
    client
      .from("calendar_events")
      .select("title, event_date")
      .eq("published", true)
      .gte("event_date", today)
      .order("event_date", { ascending: true })
      .limit(1),
  ]);

  const next = nextEvent.data?.[0];
  return {
    membershipPayments: countOf(membershipPayments, "membership payments"),
    membershipReviews: countOf(membershipReviews, "membership reviews"),
    licenseReviews: countOf(licenseReviews, "license reviews"),
    ordersToVerify: countOf(ordersToVerify, "orders to verify"),
    ordersToShip: countOf(ordersToShip, "orders to ship"),
    newInquiries: countOf(newInquiries, "inquiries"),
    fighterClaims: countOf(fighterClaims, "fighter claims"),
    lowStock: (inventory.data ?? []).filter((row) => row.on_hand <= row.low_stock_at).length,
    totalMembers: countOf(totalMembers, "members"),
    newMembers30d: countOf(newMembers, "new members"),
    ordersThisMonth: countOf(ordersThisMonth, "orders this month"),
    upcomingEvents: countOf(upcomingEvents, "upcoming events"),
    fighters: countOf(fighters, "fighters"),
    nextEvent: next ? { title: String(next.title ?? ""), date: next.event_date ? String(next.event_date) : null } : null,
    generatedAt: now.toISOString(),
  };
}
