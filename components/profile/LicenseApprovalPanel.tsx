"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronRight, Paperclip, Search } from "lucide-react";
import Link from "next/link";
import {
  formatLicenseDate,
  getRestrictionLabel,
  listLicenseUploadAttachments,
  type LicenseApplication,
} from "@/data/license-applications";
import { fetchAllLicenseApplications } from "@/lib/licenses/storage";
import {
  licenseApprovalStatusTone,
  resolveLicenseProgramTitle,
  resolveLicenseStatusLabel,
} from "@/lib/profile/license-approval-ui";

type ReviewFilter = "pending" | "needs_info" | "all";

export function LicenseApprovalPanel({ embedded = false }: { embedded?: boolean } = {}) {
  const [applications, setApplications] = useState<LicenseApplication[]>([]);
  const [filter, setFilter] = useState<ReviewFilter>("pending");
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const refreshApplications = useCallback(() => {
    void fetchAllLicenseApplications()
      .then((records) => {
        setApplications(records);
        setError("");
        setLoaded(true);
      })
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "Unable to load license applications.");
        setLoaded(true);
      });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      refreshApplications();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshApplications]);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        refreshApplications();
      }
    }

    window.addEventListener("focus", refreshApplications);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", refreshApplications);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshApplications]);

  const counts = useMemo(
    () => ({
      pending: applications.filter((application) => application.status === "pending").length,
      needs_info: applications.filter((application) => application.status === "needs_info").length,
      all: applications.length,
    }),
    [applications],
  );

  const filteredApplications = useMemo(() => {
    const statusFiltered =
      filter === "all" ? applications : applications.filter((application) => application.status === filter);
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return statusFiltered;
    }
    return statusFiltered.filter((application) => {
      const haystack = [
        application.fullName,
        application.userEmail,
        application.idNumber,
        resolveLicenseProgramTitle(application),
        getRestrictionLabel(application.restrictionCode),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [applications, filter, query]);

  const filters: { id: ReviewFilter; label: string; count: number }[] = [
    { id: "pending", label: "To review", count: counts.pending },
    { id: "needs_info", label: "Waiting on applicant", count: counts.needs_info },
    { id: "all", label: "All", count: counts.all },
  ];

  return (
    <div className="space-y-4">
      {!embedded ? (
        <div>
          <p className="text-[0.62rem] font-black uppercase tracking-[0.28em] text-red-300">Licensing</p>
          <h2 className="font-display mt-2 text-3xl uppercase text-white sm:text-4xl">Licenses</h2>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div
            aria-label="Filter applications"
            className="inline-flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1"
            role="tablist"
          >
            {filters.map((item) => (
              <button
                aria-selected={filter === item.id}
                className={`inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[0.62rem] font-black uppercase tracking-[0.12em] transition ${
                  filter === item.id ? "bg-[#FF1010] text-white" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                }`}
                key={item.id}
                onClick={() => setFilter(item.id)}
                role="tab"
                type="button"
              >
                {item.label}
                <span
                  className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[0.6rem] tabular-nums ${
                    filter === item.id
                      ? "bg-white/20 text-white"
                      : item.id === "pending" && item.count > 0
                        ? "bg-[#FF1010]/20 text-[#FF6060]"
                        : "bg-white/[0.06] text-zinc-500"
                  }`}
                >
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </div>
        <label className="relative block min-w-0 lg:ml-auto lg:w-80">
          <span className="sr-only">Search applications</span>
          <Search
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
            size={15}
          />
          <input
            className="min-h-11 w-full rounded-full border border-white/10 bg-black/40 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#FF1010]/60"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email or ID"
            type="search"
            value={query}
          />
        </label>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">
          <p className="font-bold">Couldn’t load applications.</p>
          <p className="mt-2 text-red-100/80">{error}</p>
          <button
            className="mt-4 rounded-full border border-red-300/30 px-4 py-2 text-xs font-black uppercase tracking-[0.14em] text-red-50"
            onClick={refreshApplications}
            type="button"
          >
            Retry
          </button>
        </div>
      ) : !loaded ? (
        <div aria-busy className="space-y-3">
          {[0, 1, 2].map((key) => (
            <div className="h-20 animate-pulse rounded-[1.5rem] border border-white/5 bg-white/[0.03]" key={key} />
          ))}
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="rounded-[1.75rem] border border-white/10 px-5 py-12 text-center">
          <p className="font-bold text-white">
            {query.trim() ? "No matches" : filter === "pending" ? "You’re all caught up" : "Nothing here"}
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            {query.trim()
              ? "Try a different name, email or ID."
              : filter === "pending"
                ? "New applications will show up here."
                : "No applications with this status."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredApplications.map((application) => {
            const uploads = listLicenseUploadAttachments(application.uploads);
            const attachedCount = uploads.filter((upload) => upload.attached).length;

            return (
              <Link
                className="group flex items-center gap-4 rounded-[1.35rem] border border-white/10 bg-white/[0.02] px-4 py-4 transition hover:border-[#FF1010]/35 sm:px-5"
                href={`/admin/license-approvals/${application.id}`}
                key={application.id}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-xl uppercase text-white sm:text-2xl">{application.fullName}</p>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[0.58rem] font-bold uppercase tracking-[0.08em] ${licenseApprovalStatusTone[application.status]}`}
                    >
                      {resolveLicenseStatusLabel(application.status)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-zinc-400">{application.userEmail}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                    <span>{resolveLicenseProgramTitle(application)}</span>
                    <span>{getRestrictionLabel(application.restrictionCode)}</span>
                    <span>{application.idNumber}</span>
                    <span>Submitted {formatLicenseDate(application.submittedAt)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Paperclip size={12} aria-hidden />
                      {attachedCount} files attached
                    </span>
                  </div>
                </div>
                <ChevronRight
                  aria-hidden
                  className="shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-[#FF1010]"
                  size={20}
                />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
