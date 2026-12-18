"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AdminMemberDirectoryPanel } from "@/components/admin/AdminMemberDirectoryPanel";
import { AdminMembershipApplicationsPanel } from "@/components/membership/AdminMembershipApplicationsPanel";
import { LicenseApprovalPanel } from "@/components/profile/LicenseApprovalPanel";
import { useOverviewSnapshot } from "@/lib/admin/overview-client";

/**
 * Licenses tab: license approvals and membership applications, switched with `?view=`.
 * `?view=applications` opens memberships. Legacy `?view=members` bookmarks still open the directory.
 */
export function AdminMembershipPanel() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const view = searchParams.get("view");
  const snapshot = useOverviewSnapshot(true);

  if (view === "members") {
    return <AdminMemberDirectoryPanel embedded />;
  }

  const showMemberships = view === "applications";
  const options = [
    { id: "licenses", label: "Licenses", count: snapshot?.licenseReviews ?? 0 },
    {
      id: "applications",
      label: "Memberships",
      count: (snapshot?.membershipPayments ?? 0) + (snapshot?.membershipReviews ?? 0),
    },
  ] as const;

  function select(id: (typeof options)[number]["id"]) {
    const params = new URLSearchParams(searchParams.toString());
    if (id === "applications") params.set("view", "applications");
    else params.delete("view");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="space-y-4">
      <div aria-label="Application type" className="inline-flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1" role="tablist">
        {options.map((option) => {
          const active = (option.id === "applications") === showMemberships;
          return (
            <button
              aria-selected={active}
              className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-[0.66rem] font-black uppercase tracking-[0.12em] transition ${
                active ? "bg-white text-black" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
              }`}
              key={option.id}
              onClick={() => select(option.id)}
              role="tab"
              type="button"
            >
              {option.label}
              {option.count > 0 ? (
                <span className="min-w-5 rounded-full bg-[#FF1010] px-1.5 py-0.5 text-center text-[0.6rem] tabular-nums text-white">
                  {option.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {showMemberships ? <AdminMembershipApplicationsPanel embedded /> : <LicenseApprovalPanel embedded />}
    </div>
  );
}
