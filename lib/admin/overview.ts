/**
 * Admin Overview: the counts the dashboard shows, and the to-do list built from them.
 * No app imports, so node:test can load it directly.
 */

export type OverviewSnapshot = {
  membershipPayments: number;
  membershipReviews: number;
  licenseReviews: number;
  ordersToVerify: number;
  ordersToShip: number;
  newInquiries: number;
  fighterClaims: number;
  /** Products at or below their low-stock level (sold out included). Older cached snapshots may lack it. */
  lowStock?: number;
  totalMembers: number;
  newMembers30d: number;
  ordersThisMonth: number;
  upcomingEvents: number;
  nextEvent: { title: string; date: string | null } | null;
  fighters: number;
  generatedAt: string;
};

export type OverviewTaskId =
  | "membership-payments"
  | "membership-reviews"
  | "license-reviews"
  | "orders-verify"
  | "orders-ship"
  | "inquiries"
  | "fighter-claims"
  | "low-stock";

export type OverviewTask = {
  id: OverviewTaskId;
  /** Short name used in the "all clear" line. */
  name: string;
  count: number;
  /** Sentence shown when there is work, e.g. "2 membership payments to verify". */
  title: string;
  detail: string;
  href: string;
};

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function buildOverviewTasks(s: OverviewSnapshot): OverviewTask[] {
  return [
    {
      id: "membership-payments",
      name: "Membership payments",
      count: s.membershipPayments,
      title: `${plural(s.membershipPayments, "membership payment", "membership payments")} to verify`,
      detail: "Check the receipt, then approve the payment.",
      href: "/profile?tab=licenses&view=applications",
    },
    {
      id: "membership-reviews",
      name: "Membership applications",
      count: s.membershipReviews,
      title: `${plural(s.membershipReviews, "membership application", "membership applications")} to review`,
      detail: "Check documents and move each one to the next step.",
      href: "/profile?tab=licenses&view=applications",
    },
    {
      id: "license-reviews",
      name: "Licenses",
      count: s.licenseReviews,
      title: `${plural(s.licenseReviews, "license application", "license applications")} to approve`,
      detail: "Fighter, coach and official licenses waiting for a decision.",
      href: "/profile?tab=licenses",
    },
    {
      id: "orders-verify",
      name: "Shop payments",
      count: s.ordersToVerify,
      title: `${plural(s.ordersToVerify, "shop payment", "shop payments")} to confirm`,
      detail: "Bank or cash payments that need a manual check.",
      href: "/profile?tab=shop&view=orders",
    },
    {
      id: "orders-ship",
      name: "Orders to ship",
      count: s.ordersToShip,
      title: `${plural(s.ordersToShip, "paid order", "paid orders")} to pack and ship`,
      detail: "Paid and waiting to be packed or handed to the courier.",
      href: "/profile?tab=shop&view=orders",
    },
    {
      id: "inquiries",
      name: "Inquiries",
      count: s.newInquiries,
      title: `${plural(s.newInquiries, "new inquiry", "new inquiries")} to answer`,
      detail: "Messages from the contact, partnership and seminar forms.",
      href: "/admin/inquiries",
    },
    {
      id: "fighter-claims",
      name: "Fighter claims",
      count: s.fighterClaims,
      title: `${plural(s.fighterClaims, "fighter profile claim", "fighter profile claims")} to review`,
      detail: "People asking to link a Latayanology fighter profile to their account.",
      href: "/profile?tab=latayanology&section=claims",
    },
    {
      id: "low-stock",
      name: "Stock",
      count: s.lowStock ?? 0,
      title: `${plural(s.lowStock ?? 0, "product", "products")} low or sold out`,
      detail: "Restock or update the count in Inventory.",
      href: "/profile?tab=shop&view=inventory",
    },
  ];
}

/** Open tasks first, biggest queue first; then the clear ones in their usual order. */
export function splitOverviewTasks(tasks: OverviewTask[]) {
  const open = tasks.filter((task) => task.count > 0).sort((a, b) => b.count - a.count);
  const clear = tasks.filter((task) => task.count === 0);
  return { open, clear, openTotal: open.reduce((sum, task) => sum + task.count, 0) };
}

export function isOverviewSnapshot(value: unknown): value is OverviewSnapshot {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.generatedAt === "string" && typeof record.membershipPayments === "number";
}

export function describeAge(generatedAt: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(generatedAt).getTime()) / 1000));
  if (!Number.isFinite(seconds) || seconds < 45) return "Updated just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `Updated ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `Updated ${hours} hr ago`;
}
