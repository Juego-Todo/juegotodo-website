"use client";

import { Download, MoreHorizontal, Plus, Search, SlidersHorizontal, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { calendarEventTypeColors, calendarEventTypeLabels } from "@/data/calendar-entries";
import { categoryLegendTypes, type CategoryStat, type EventCategory } from "@/data/event-categories";
import { EventLegendPopover } from "@/components/admin/calendar/EventPlatformUi";
import type { AdminCalendarView } from "@/lib/admin/calendar-dashboard";

const viewOptions: { id: AdminCalendarView; label: string }[] = [
  { id: "timeline", label: "Timeline" },
  { id: "calendar", label: "Month" },
  { id: "agenda", label: "Agenda" },
  { id: "list", label: "List" },
  { id: "year", label: "Year" },
  { id: "analytics", label: "Insights" },
];

export function AdminCalendarHeader({
  search,
  onSearchChange,
  onCreate,
  onImport,
  onExport,
  onOpenFilters,
  activeFilterCount,
  category,
  view,
  onViewChange,
  stats,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onExport: () => void;
  onOpenFilters: () => void;
  activeFilterCount: number;
  category: EventCategory;
  view: AdminCalendarView;
  onViewChange: (view: AdminCalendarView) => void;
  stats: CategoryStat[];
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">Search events</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            className="min-h-11 w-full rounded-full border border-white/10 bg-black/35 pl-11 pr-4 text-sm text-white outline-none placeholder:text-zinc-500 focus:border-[#FF1010]/60"
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search events or venues"
            type="search"
            value={search}
          />
        </label>
        <div className="flex shrink-0 flex-wrap gap-2 sm:ml-auto">
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#FF1010] px-4 text-[0.62rem] font-black uppercase tracking-[0.16em] text-white transition hover:bg-[#ff2828]"
            onClick={onCreate}
            type="button"
          >
            <Plus size={14} /> New event
          </button>
          <button
            aria-label="Filters"
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-zinc-300 hover:text-white"
            onClick={onOpenFilters}
            type="button"
          >
            <SlidersHorizontal size={16} />
            {activeFilterCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FF1010] px-1 text-[0.55rem] font-black text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <CategoryLegendButton category={category} />
          <div className="relative" ref={menuRef}>
            <button
              aria-label="More actions"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-zinc-300 hover:text-white"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              <MoreHorizontal size={16} />
            </button>
            {menuOpen ? (
              <div className="absolute left-0 top-[calc(100%+0.5rem)] z-20 min-w-[12rem] overflow-hidden rounded-2xl border border-white/10 bg-[#111] shadow-2xl sm:left-auto sm:right-0">
                <button
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                  onClick={() => {
                    onImport();
                    setMenuOpen(false);
                  }}
                  type="button"
                >
                  <Upload size={14} /> Import events
                </button>
                <button
                  className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                  onClick={() => {
                    onExport();
                    setMenuOpen(false);
                  }}
                  type="button"
                >
                  <Download size={14} /> Export events
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div aria-label="View" className="inline-flex gap-1 rounded-full border border-white/10 bg-white/[0.03] p-1" role="tablist">
            {viewOptions.map((option) => (
              <button
                aria-selected={view === option.id}
                className={`min-h-9 shrink-0 whitespace-nowrap rounded-full px-3.5 text-[0.62rem] font-black uppercase tracking-[0.12em] transition ${
                  view === option.id ? "bg-white text-black" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white"
                }`}
                key={option.id}
                onClick={() => onViewChange(option.id)}
                role="tab"
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 lg:ml-auto">
          {stats.map((stat) => (
            <Stat key={stat.label} label={stat.label} tone={stat.tone} value={stat.value} />
          ))}
        </dl>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "text-white" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dd className={`font-display text-lg leading-none tabular-nums ${tone}`}>{value}</dd>
      <dt className="text-[0.58rem] font-black uppercase tracking-[0.14em] text-zinc-500">{label}</dt>
    </div>
  );
}

function CategoryLegendButton({ category }: { category: EventCategory }) {
  const types = categoryLegendTypes(category);
  return (
    <EventLegendPopover
      items={types.map((type) => ({
        type,
        label: calendarEventTypeLabels[type],
        color: calendarEventTypeColors[type].legend,
      }))}
    />
  );
}
