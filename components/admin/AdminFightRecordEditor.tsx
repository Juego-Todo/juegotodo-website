"use client";

import { ArrowLeft, ChevronDown, ChevronRight, ExternalLink, Plus, RefreshCw, Search, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/auth/admin-fetch";
import {
  BOUT_CATEGORIES,
  BOUT_RESULT_LABELS,
  BOUT_RESULTS,
  type BoutResult,
} from "@/lib/fight-records/admin-edit";
import type { AdminBoutRow, AdminEventOption, AdminFighterRow } from "@/lib/fight-records/admin-server";

const labelClassName = "text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500";
const inputClassName =
  "mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-[#FF1010]/60";
const pillButtonClassName =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-4 uppercase transition disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClassName = `${pillButtonClassName} border-[#FF1010]/60 bg-[#FF1010] text-white hover:bg-[#e00e0e]`;
const quietButtonClassName = `${pillButtonClassName} border-white/10 text-zinc-300 hover:border-white/25 hover:text-white`;
const NEW_EVENT = "__new__";

const RESULT_TONE: Record<BoutResult, string> = {
  win: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  loss: "border-red-500/40 bg-red-500/15 text-red-200",
  draw: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  no_contest: "border-zinc-500/40 bg-zinc-500/15 text-zinc-300",
  "": "border-white/10 bg-white/[0.04] text-zinc-500",
};

const RESULT_SHORT: Record<BoutResult, string> = { win: "W", loss: "L", draw: "D", no_contest: "NC", "": "—" };

function formatDate(value: string | null) {
  if (!value) return "Date TBA";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

async function readJson<T>(response: Response): Promise<T & { error?: string }> {
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || `Request failed (${response.status}).`);
  return payload;
}

function FormField({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClassName}>{label}</span>
      {children}
    </label>
  );
}

function Notice({ tone, children }: { tone: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p
      className={`rounded-xl border px-3 py-2 text-sm ${
        tone === "ok" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-100" : "border-red-500/30 bg-red-500/10 text-red-100"
      }`}
      role={tone === "ok" ? "status" : "alert"}
    >
      {children}
    </p>
  );
}

/** W / L / D tallies: the one bold element on the page. */
function RecordTally({ fighter }: { fighter: AdminFighterRow }) {
  const items: Array<[string, number, string]> = [
    ["Wins", fighter.wins, "text-emerald-300"],
    ["Losses", fighter.losses, "text-red-300"],
    ["Draws", fighter.draws, "text-amber-200"],
  ];
  if (fighter.noContests) items.push(["No contest", fighter.noContests, "text-zinc-300"]);
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {items.map(([label, value, tone]) => (
        <div key={label}>
          <dt className={labelClassName}>{label}</dt>
          <dd className={`font-display text-4xl leading-none ${tone}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

type BoutDraft = {
  result: BoutResult;
  opponentId: string;
  eventId: string;
  newEventName: string;
  newEventDate: string;
  newEventVenue: string;
  method: string;
  round: string;
  timeRemaining: string;
  category: string;
  division: string;
};

function draftFromBout(bout: AdminBoutRow | null): BoutDraft {
  return {
    result: bout?.result ?? "",
    opponentId: bout?.opponent?.id ?? "",
    eventId: bout?.eventId ?? "",
    newEventName: "",
    newEventDate: "",
    newEventVenue: "",
    method: bout?.method ?? "",
    round: bout?.round ?? "",
    timeRemaining: bout?.timeRemaining ?? "",
    category: bout?.category ?? "",
    division: bout?.division ?? "",
  };
}

function BoutForm({
  bout,
  fighter,
  fighters,
  events,
  onCancel,
  onSaved,
}: {
  bout: AdminBoutRow | null;
  fighter: AdminFighterRow;
  fighters: AdminFighterRow[];
  events: AdminEventOption[];
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState<BoutDraft>(() => draftFromBout(bout));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isNew = bout === null;
  const set = <K extends keyof BoutDraft>(key: K, value: BoutDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const opponents = useMemo(() => fighters.filter((row) => row.id !== fighter.id), [fighters, fighter.id]);
  const opponentName = opponents.find((row) => row.id === draft.opponentId)?.displayName ?? "the opponent";

  async function save() {
    setBusy(true);
    setError("");
    const body: Record<string, unknown> = {
      fighterId: fighter.id,
      result: draft.result,
      opponentId: draft.opponentId,
      method: draft.method,
      round: draft.round,
      timeRemaining: draft.timeRemaining,
      category: draft.category,
      division: draft.division,
    };
    if (draft.eventId === NEW_EVENT) {
      body.newEvent = { name: draft.newEventName, eventDate: draft.newEventDate, venue: draft.newEventVenue };
    } else {
      body.eventId = draft.eventId;
    }
    try {
      await readJson(
        await adminFetch(isNew ? "/api/admin/fight-records/bouts" : `/api/admin/fight-records/bouts/${bout.boutId}`, {
          method: isNew ? "POST" : "PATCH",
          body: JSON.stringify(body),
        }),
      );
      onSaved(isNew ? "Fight added. The public record is updated." : "Fight saved. The public record is updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save fight.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!bout) return;
    const name = bout.opponent?.displayName ?? "this opponent";
    if (!window.confirm(`Delete the fight against ${name}? It will be removed from both fighters' records.`)) return;
    setBusy(true);
    setError("");
    try {
      await readJson(
        await adminFetch(`/api/admin/fight-records/bouts/${bout.boutId}?fighterId=${encodeURIComponent(fighter.id)}`, {
          method: "DELETE",
        }),
      );
      onSaved("Fight deleted. The public record is updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete fight.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 bg-white/[0.03] px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-white">{isNew ? "New fight" : "Edit fight"}</p>
        <button
          aria-label="Close without saving"
          className="grid h-9 w-9 place-items-center rounded-full text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
          onClick={onCancel}
          type="button"
        >
          <X aria-hidden size={16} />
        </button>
      </div>

      <div>
        <span className={`block ${labelClassName}`}>{fighter.displayName}&apos;s result</span>
        <div
          aria-label="Result"
          className="mt-1.5 inline-flex max-w-full flex-wrap gap-1 rounded-2xl border border-white/10 bg-black/40 p-1"
          role="radiogroup"
        >
          {BOUT_RESULTS.map((value) => (
            <button
              aria-checked={draft.result === value}
              className={`min-h-10 rounded-xl border px-3.5 uppercase transition ${
                draft.result === value ? RESULT_TONE[value] : "border-transparent text-zinc-400 hover:text-white"
              }`}
              key={value || "unset"}
              onClick={() => set("result", value)}
              role="radio"
              type="button"
            >
              <span className="text-[0.62rem] font-black tracking-[0.12em]">{BOUT_RESULT_LABELS[value]}</span>
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">
          {draft.result === "win" || draft.result === "loss"
            ? `${opponentName} gets the opposite result automatically.`
            : "The opponent gets the same result automatically."}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Opponent">
          <select className={inputClassName} onChange={(event) => set("opponentId", event.target.value)} value={draft.opponentId}>
            <option value="">Choose opponent…</option>
            {opponents.map((row) => (
              <option key={row.id} value={row.id}>
                {row.displayName}
                {row.gym ? ` — ${row.gym}` : ""}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Event">
          <select className={inputClassName} onChange={(event) => set("eventId", event.target.value)} value={draft.eventId}>
            <option value="">Choose event…</option>
            {events.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} · {formatDate(row.eventDate)}
              </option>
            ))}
            <option value={NEW_EVENT}>+ New event…</option>
          </select>
        </FormField>
        {draft.eventId === NEW_EVENT ? (
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
            <FormField label="New event name">
              <input className={inputClassName} onChange={(event) => set("newEventName", event.target.value)} value={draft.newEventName} />
            </FormField>
            <FormField label="Date">
              <input className={inputClassName} onChange={(event) => set("newEventDate", event.target.value)} type="date" value={draft.newEventDate} />
            </FormField>
            <FormField label="Venue">
              <input className={inputClassName} onChange={(event) => set("newEventVenue", event.target.value)} value={draft.newEventVenue} />
            </FormField>
          </div>
        ) : null}
        <FormField label="Method">
          <input
            className={inputClassName}
            list="fight-record-methods"
            onChange={(event) => set("method", event.target.value)}
            placeholder="Decision, KO, Submission…"
            value={draft.method}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Round">
            <input className={inputClassName} onChange={(event) => set("round", event.target.value)} placeholder="2" value={draft.round} />
          </FormField>
          <FormField label="Time">
            <input className={inputClassName} onChange={(event) => set("timeRemaining", event.target.value)} placeholder="1:42" value={draft.timeRemaining} />
          </FormField>
        </div>
        <FormField label="Category">
          <select className={inputClassName} onChange={(event) => set("category", event.target.value)} value={draft.category}>
            {BOUT_CATEGORIES.map((value) => (
              <option key={value || "none"} value={value}>
                {value ? value[0].toUpperCase() + value.slice(1) : "Not set"}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Division">
          <input className={inputClassName} onChange={(event) => set("division", event.target.value)} placeholder="Lightweight" value={draft.division} />
        </FormField>
      </div>
      <datalist id="fight-record-methods">
        {["Decision", "Unanimous Decision", "Split Decision", "KO", "TKO", "Submission", "Disqualification", "Forfeit"].map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>

      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="flex flex-wrap items-center gap-2 text-[0.62rem] font-black tracking-[0.14em]">
        <button className={primaryButtonClassName} disabled={busy} onClick={() => void save()} type="button">
          {busy ? "Saving…" : isNew ? "Add fight" : "Save fight"}
        </button>
        <button className={quietButtonClassName} disabled={busy} onClick={onCancel} type="button">
          Cancel
        </button>
        {isNew ? null : (
          <button
            className={`${pillButtonClassName} ml-auto border-transparent text-red-300 hover:bg-red-500/10 hover:text-red-100`}
            disabled={busy}
            onClick={() => void remove()}
            type="button"
          >
            <Trash2 aria-hidden size={14} />
            Delete
          </button>
        )}
      </div>
    </div>
  );
}

function ProfileSection({ fighter, onSaved }: { fighter: AdminFighterRow; onSaved: (message: string) => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => ({ ...fighter }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty =
    draft.displayName !== fighter.displayName ||
    draft.nickname !== fighter.nickname ||
    draft.gym !== fighter.gym ||
    draft.hometown !== fighter.hometown ||
    draft.height !== fighter.height ||
    draft.weightClass !== fighter.weightClass ||
    draft.publicVisibility !== fighter.publicVisibility;

  async function save(patch: Partial<AdminFighterRow> = draft) {
    setBusy(true);
    setError("");
    const next = { ...draft, ...patch };
    try {
      await readJson(
        await adminFetch(`/api/admin/fight-records/fighters/${fighter.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            displayName: next.displayName,
            nickname: next.nickname,
            gym: next.gym,
            hometown: next.hometown,
            height: next.height,
            weightClass: next.weightClass,
            publicVisibility: next.publicVisibility,
          }),
        }),
      );
      onSaved("Fighter details saved. The public profile is updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save fighter.");
    } finally {
      setBusy(false);
    }
  }

  const summary = [fighter.weightClass, fighter.height, fighter.hometown].filter(Boolean).join(" · ") || "No details yet";
  const text = (
    key: "displayName" | "nickname" | "gym" | "hometown" | "height" | "weightClass",
    label: string,
    placeholder: string,
  ) => (
    <FormField label={label}>
      <input
        className={inputClassName}
        onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
        placeholder={placeholder}
        value={draft[key]}
      />
    </FormField>
  );

  return (
    <section className="overflow-hidden rounded-[1.25rem] border border-white/10 bg-white/[0.02]">
      {/* Visibility is a switch in a list row (HIG: toggles › Best practices). */}
      <div className="flex min-h-[3.75rem] items-center gap-4 px-4 py-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Show on public search</p>
          <p className="text-xs text-zinc-500">Hidden fighters keep their fights but have no public page.</p>
        </div>
        <button
          aria-checked={fighter.publicVisibility}
          aria-label="Show on public search"
          className={`relative h-7 w-12 shrink-0 rounded-full border transition disabled:opacity-50 ${
            fighter.publicVisibility ? "border-[#FF1010] bg-[#FF1010]" : "border-white/15 bg-white/10"
          }`}
          disabled={busy}
          onClick={() => void save({ publicVisibility: !fighter.publicVisibility })}
          role="switch"
          type="button"
        >
          <span
            className={`absolute top-0.5 h-[1.375rem] w-[1.375rem] rounded-full bg-white shadow transition-all ${
              fighter.publicVisibility ? "left-[1.4rem]" : "left-0.5"
            }`}
          />
        </button>
      </div>

      <div className="border-t border-white/[0.06]">
        <button
          aria-expanded={open}
          className="flex min-h-[3.75rem] w-full items-center gap-4 px-4 py-3 text-left transition hover:bg-white/[0.03] sm:px-5"
          onClick={() => setOpen((value) => !value)}
          type="button"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">Fighter details</span>
            <span className="block truncate text-xs text-zinc-500">{summary}</span>
          </span>
          <ChevronDown aria-hidden className={`shrink-0 text-zinc-500 transition ${open ? "rotate-180" : ""}`} size={18} />
        </button>
        {open ? (
          <div className="space-y-4 px-4 pb-4 sm:px-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {text("displayName", "Name", "Full name")}
              {text("nickname", "Nickname", "Optional")}
              {text("gym", "Gym", "Gym or club")}
              {text("weightClass", "Weight class", "55 kg")}
              {text("height", "Height", "158 cm")}
              {text("hometown", "Hometown", "City or province")}
            </div>
            {error ? <Notice tone="error">{error}</Notice> : null}
            {dirty ? (
              <div className="flex flex-wrap items-center gap-2 text-[0.62rem] font-black tracking-[0.14em]">
                <button className={primaryButtonClassName} disabled={busy} onClick={() => void save()} type="button">
                  {busy ? "Saving…" : "Save details"}
                </button>
                <button className={quietButtonClassName} disabled={busy} onClick={() => setDraft({ ...fighter })} type="button">
                  Undo
                </button>
                <span className="text-xs font-normal normal-case tracking-normal text-zinc-500">Unsaved changes</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function FighterDetail({
  fighter,
  fighters,
  events,
  onBack,
  onChanged,
}: {
  fighter: AdminFighterRow;
  fighters: AdminFighterRow[];
  events: AdminEventOption[];
  onBack: () => void;
  onChanged: () => Promise<void>;
}) {
  const [bouts, setBouts] = useState<AdminBoutRow[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const loadBouts = useCallback(async () => {
    try {
      const payload = await readJson<{ bouts: AdminBoutRow[] }>(await adminFetch(`/api/admin/fight-records/fighters/${fighter.id}`));
      setBouts(payload.bouts);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load fights.");
      setBouts([]);
    }
  }, [fighter.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadBouts(), 0);
    return () => window.clearTimeout(timer);
  }, [loadBouts]);

  async function handleSaved(message: string) {
    setEditing(null);
    setNotice(message);
    await Promise.all([loadBouts(), onChanged()]);
  }

  const meta = [fighter.nickname ? `“${fighter.nickname}”` : "", fighter.gym || "No gym listed"].filter(Boolean).join(" · ");

  return (
    <div className="min-w-0 space-y-5">
      <button
        className="inline-flex min-h-10 items-center gap-1.5 text-[0.6rem] font-black uppercase tracking-[0.14em] text-zinc-400 transition hover:text-white lg:hidden"
        onClick={onBack}
        type="button"
      >
        <ArrowLeft aria-hidden size={14} />
        All fighters
      </button>

      <header className="rounded-[1.5rem] border border-white/10 bg-[radial-gradient(circle_at_100%_0%,rgba(255,16,16,0.14),transparent_55%)] px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-3xl uppercase leading-none text-white sm:text-4xl">{fighter.displayName}</h3>
            <p className="mt-2 text-sm text-zinc-400">
              {meta}
              {fighter.publicVisibility ? "" : " · Hidden from public"}
            </p>
          </div>
          {fighter.publicVisibility ? (
            <Link
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-[0.6rem] font-black uppercase tracking-[0.14em] text-zinc-300 transition hover:border-white/25 hover:text-white"
              href={`/latayanology/fighters/${fighter.slug}`}
              target="_blank"
            >
              Public page
              <ExternalLink aria-hidden size={13} />
            </Link>
          ) : null}
        </div>
        <div className="mt-5">
          <RecordTally fighter={fighter} />
        </div>
      </header>

      {notice ? <Notice tone="ok">{notice}</Notice> : null}

      <section>
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <h4 className={labelClassName}>Fights {bouts ? `· ${bouts.length}` : ""}</h4>
          {editing === "new" ? null : (
            <button
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[#FF4040] transition hover:bg-[#FF1010]/10 hover:text-white"
              onClick={() => {
                setNotice("");
                setEditing("new");
              }}
              type="button"
            >
              <Plus aria-hidden size={15} />
              <span className="text-[0.62rem] font-black uppercase tracking-[0.14em]">Add fight</span>
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-[1.25rem] border border-white/10 bg-white/[0.02]">
          {editing === "new" ? (
            <div className="border-b border-white/[0.06]">
              <BoutForm
                bout={null}
                events={events}
                fighter={fighter}
                fighters={fighters}
                onCancel={() => setEditing(null)}
                onSaved={(message) => void handleSaved(message)}
              />
            </div>
          ) : null}

          {error ? <div className="p-4"><Notice tone="error">{error}</Notice></div> : null}
          {bouts === null ? (
            <div className="space-y-2 p-4" aria-hidden>
              <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" />
              <div className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
            </div>
          ) : null}
          {bouts && bouts.length === 0 && !error && editing !== "new" ? (
            <p className="px-5 py-8 text-center text-sm text-zinc-500">No fights on record yet. Use Add fight to enter the first one.</p>
          ) : null}

          <ul className="divide-y divide-white/[0.06]">
            {(bouts ?? []).map((bout) => (
              <li key={bout.boutId}>
                {editing === bout.boutId ? (
                  <BoutForm
                    bout={bout}
                    events={events}
                    fighter={fighter}
                    fighters={fighters}
                    onCancel={() => setEditing(null)}
                    onSaved={(message) => void handleSaved(message)}
                  />
                ) : (
                  <button
                    className="group flex min-h-[4.25rem] w-full items-center gap-4 px-4 py-3 text-left transition hover:bg-white/[0.03] sm:px-5"
                    onClick={() => {
                      setNotice("");
                      setEditing(bout.boutId);
                    }}
                    type="button"
                  >
                    <span
                      aria-label={BOUT_RESULT_LABELS[bout.result]}
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border font-display text-lg ${RESULT_TONE[bout.result]}`}
                    >
                      {RESULT_SHORT[bout.result]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">
                        vs {bout.opponent?.displayName ?? "Opponent not set"}
                      </span>
                      <span className="block truncate text-xs text-zinc-500">
                        {[bout.eventName, formatDate(bout.eventDate)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="hidden max-w-[16rem] shrink-0 truncate text-right text-xs text-zinc-400 sm:block">
                      {[bout.method, bout.round ? `R${bout.round.replace(/^r/i, "")}` : ""].filter(Boolean).join(" · ")}
                    </span>
                    <ChevronRight aria-hidden className="shrink-0 text-zinc-600 transition group-hover:text-white" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <ProfileSection
        fighter={fighter}
        key={`${fighter.id}:${fighter.displayName}:${fighter.gym}:${fighter.publicVisibility}`}
        onSaved={(message) => void handleSaved(message)}
      />
    </div>
  );
}

function initialOf(name: string) {
  const letter = name.trim().charAt(0).toUpperCase();
  return /[A-Z]/.test(letter) ? letter : "#";
}

export function AdminFightRecordEditor() {
  const [fighters, setFighters] = useState<AdminFighterRow[]>([]);
  const [events, setEvents] = useState<AdminEventOption[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const payload = await readJson<{ fighters: AdminFighterRow[]; events: AdminEventOption[] }>(
        await adminFetch("/api/admin/fight-records/fighters"),
      );
      setFighters(payload.fighters);
      setEvents(payload.events);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load fighters.");
    } finally {
      setLoaded(true);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase();
    const rows = query
      ? fighters.filter((row) => [row.displayName, row.nickname, row.gym, row.weightClass].join(" ").toLowerCase().includes(query))
      : fighters;
    const map = new Map<string, AdminFighterRow[]>();
    for (const row of rows) {
      const key = initialOf(row.displayName);
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return { count: rows.length, sections: [...map.entries()] };
  }, [fighters, search]);

  const selected = fighters.find((row) => row.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:items-start">
        {/* Sidebar list: stays in view while the detail scrolls (HIG: lists-and-tables, sidebars). */}
        <aside
          className={`min-w-0 overflow-hidden rounded-[1.5rem] border border-white/10 bg-white/[0.02] lg:sticky lg:top-24 ${
            selected ? "hidden lg:block" : ""
          }`}
        >
          <div className="space-y-2 border-b border-white/[0.06] p-3">
            <div className="flex gap-2">
              <label className="relative block min-w-0 flex-1">
                <span className="sr-only">Search fighters</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                <input
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-black/40 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#FF1010]/60"
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name or gym"
                  type="search"
                  value={search}
                />
              </label>
              <button
                aria-label="Reload fighters"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 text-zinc-400 transition hover:text-white"
                onClick={() => void load()}
                type="button"
              >
                <RefreshCw aria-hidden className={refreshing ? "animate-spin" : ""} size={15} />
              </button>
            </div>
            <p className="px-1 text-xs text-zinc-500">
              {loaded ? `${groups.count} of ${fighters.length} fighters` : "Loading fighters…"}
            </p>
          </div>

          <div className="max-h-[60vh] overflow-y-auto overscroll-contain [scrollbar-color:rgba(255,255,255,0.15)_transparent] [scrollbar-width:thin] lg:max-h-[calc(100vh-15rem)]">
            {!loaded ? (
              <div className="space-y-2 p-3" aria-hidden>
                {[0, 1, 2, 3, 4].map((key) => (
                  <div className="h-12 animate-pulse rounded-xl bg-white/[0.04]" key={key} />
                ))}
              </div>
            ) : groups.count === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-zinc-500">No fighters match “{search}”.</p>
            ) : (
              groups.sections.map(([letter, rows]) => (
                <div key={letter}>
                  <p className="sticky top-0 z-10 bg-[#0d0d0d]/95 px-4 py-1.5 text-[0.62rem] font-black tracking-[0.16em] text-zinc-500 backdrop-blur">
                    {letter}
                  </p>
                  <ul className="px-2 pb-1">
                    {rows.map((row) => (
                      <li key={row.id}>
                        <button
                          aria-current={row.id === selectedId ? "true" : undefined}
                          className={`flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                            row.id === selectedId ? "bg-[#FF1010]/15 ring-1 ring-inset ring-[#FF1010]/40" : "hover:bg-white/[0.04]"
                          }`}
                          onClick={() => setSelectedId(row.id)}
                          type="button"
                        >
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="block truncate font-semibold text-white">{row.displayName}</span>
                            <span className="block truncate text-xs text-zinc-500">{row.gym || "No gym listed"}</span>
                          </span>
                          <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-400">
                            {row.wins}-{row.losses}-{row.draws}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </aside>

        <div className={`min-w-0 ${selected ? "" : "hidden lg:block"}`}>
          {selected ? (
            <FighterDetail
              events={events}
              fighter={selected}
              fighters={fighters}
              key={selected.id}
              onBack={() => setSelectedId(null)}
              onChanged={load}
            />
          ) : (
            <div className="grid min-h-[22rem] place-items-center rounded-[1.5rem] border border-dashed border-white/10 px-6 text-center">
              <div className="max-w-sm">
                <p className="font-display text-2xl uppercase text-white">Choose a fighter</p>
                <p className="mt-2 text-sm leading-6 text-zinc-400">
                  Fix their fights or details. Wins, losses and draws are counted from the fights, and every save shows on
                  the public Latayanology pages straight away.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
