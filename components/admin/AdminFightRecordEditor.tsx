"use client";

import { ArrowLeft, ExternalLink, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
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
const NEW_EVENT = "__new__";

const RESULT_TONE: Record<BoutResult, string> = {
  win: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  loss: "border-red-500/40 bg-red-500/10 text-red-200",
  draw: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  no_contest: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
  "": "border-white/10 bg-white/[0.03] text-zinc-400",
};

function recordText(fighter: Pick<AdminFighterRow, "wins" | "losses" | "draws" | "noContests">) {
  const base = `${fighter.wins}-${fighter.losses}-${fighter.draws}`;
  return fighter.noContests ? `${base} (${fighter.noContests} NC)` : base;
}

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

type Field = { label: string; children: React.ReactNode; className?: string };
function FormField({ label, children, className = "" }: Field) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClassName}>{label}</span>
      {children}
    </label>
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
    const opponentName = bout.opponent?.displayName ?? "this opponent";
    if (!window.confirm(`Delete the fight against ${opponentName}? It will be removed from both fighters' records.`)) return;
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
    <div className="rounded-[1.25rem] border border-[#FF1010]/30 bg-[#FF1010]/[0.04] p-3 sm:p-4">
      <p className="text-[0.62rem] font-black uppercase tracking-[0.16em] text-white">
        {isNew ? `Add a fight for ${fighter.displayName}` : "Edit fight"}
      </p>

      <div className="mt-3">
        <span className={labelClassName}>{fighter.displayName}&apos;s result</span>
        <div className="mt-1.5 flex flex-wrap gap-2 text-[0.62rem] font-black tracking-[0.12em]">
          {BOUT_RESULTS.map((value) => (
            <button
              aria-pressed={draft.result === value}
              className={`${pillButtonClassName} ${
                draft.result === value ? RESULT_TONE[value] : "border-white/10 text-zinc-400 hover:text-white"
              }`}
              key={value || "unset"}
              onClick={() => set("result", value)}
              type="button"
            >
              {BOUT_RESULT_LABELS[value]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">The opponent gets the opposite result automatically.</p>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            placeholder="e.g. Decision, KO, Submission"
            value={draft.method}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Round">
            <input className={inputClassName} onChange={(event) => set("round", event.target.value)} placeholder="e.g. 2" value={draft.round} />
          </FormField>
          <FormField label="Time">
            <input className={inputClassName} onChange={(event) => set("timeRemaining", event.target.value)} placeholder="e.g. 1:42" value={draft.timeRemaining} />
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
          <input className={inputClassName} onChange={(event) => set("division", event.target.value)} placeholder="e.g. Lightweight" value={draft.division} />
        </FormField>
      </div>
      <datalist id="fight-record-methods">
        {["Decision", "Unanimous Decision", "Split Decision", "KO", "TKO", "Submission", "Disqualification", "Forfeit"].map(
          (value) => (
            <option key={value} value={value} />
          ),
        )}
      </datalist>

      {error ? (
        <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-100" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2 text-[0.62rem] font-black tracking-[0.14em]">
        <button
          className={`${pillButtonClassName} border-[#FF1010]/60 bg-[#FF1010] text-white hover:bg-[#e00e0e]`}
          disabled={busy}
          onClick={() => void save()}
          type="button"
        >
          {busy ? "Saving…" : isNew ? "Add fight" : "Save fight"}
        </button>
        <button className={`${pillButtonClassName} border-white/10 text-zinc-300 hover:text-white`} disabled={busy} onClick={onCancel} type="button">
          Cancel
        </button>
        {isNew ? null : (
          <button
            className={`${pillButtonClassName} ml-auto border-red-500/30 text-red-300 hover:border-red-500/60 hover:text-red-100`}
            disabled={busy}
            onClick={() => void remove()}
            type="button"
          >
            <Trash2 aria-hidden size={14} />
            Delete fight
          </button>
        )}
      </div>
    </div>
  );
}

function ProfileForm({ fighter, onSaved }: { fighter: AdminFighterRow; onSaved: (message: string) => void }) {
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

  async function save() {
    setBusy(true);
    setError("");
    try {
      await readJson(
        await adminFetch(`/api/admin/fight-records/fighters/${fighter.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            displayName: draft.displayName,
            nickname: draft.nickname,
            gym: draft.gym,
            hometown: draft.hometown,
            height: draft.height,
            weightClass: draft.weightClass,
            publicVisibility: draft.publicVisibility,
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

  const text = (key: "displayName" | "nickname" | "gym" | "hometown" | "height" | "weightClass", label: string) => (
    <FormField label={label}>
      <input
        className={inputClassName}
        onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))}
        value={draft[key]}
      />
    </FormField>
  );

  return (
    <section className="rounded-[1.25rem] border border-white/10 bg-white/[0.02] p-3 sm:p-4">
      <p className="text-[0.62rem] font-black uppercase tracking-[0.16em] text-zinc-400">Fighter details</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {text("displayName", "Name")}
        {text("nickname", "Nickname")}
        {text("gym", "Gym")}
        {text("weightClass", "Weight class")}
        {text("height", "Height")}
        {text("hometown", "Hometown")}
      </div>
      <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-zinc-300">
        <input
          checked={draft.publicVisibility}
          className="h-4 w-4 accent-[#FF1010]"
          onChange={(event) => setDraft((prev) => ({ ...prev, publicVisibility: event.target.checked }))}
          type="checkbox"
        />
        Show this fighter on the public Latayanology search
      </label>
      {error ? (
        <p className="mt-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-100" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2 text-[0.62rem] font-black tracking-[0.14em]">
        <button
          className={`${pillButtonClassName} border-[#FF1010]/60 bg-[#FF1010] text-white hover:bg-[#e00e0e]`}
          disabled={!dirty || busy}
          onClick={() => void save()}
          type="button"
        >
          {busy ? "Saving…" : "Save details"}
        </button>
        {dirty ? (
          <button
            className={`${pillButtonClassName} border-white/10 text-zinc-300 hover:text-white`}
            disabled={busy}
            onClick={() => setDraft({ ...fighter })}
            type="button"
          >
            Undo changes
          </button>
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
      const payload = await readJson<{ bouts: AdminBoutRow[] }>(
        await adminFetch(`/api/admin/fight-records/fighters/${fighter.id}`),
      );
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

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            className="mb-2 inline-flex min-h-9 items-center gap-1.5 text-[0.6rem] font-black uppercase tracking-[0.14em] text-zinc-500 transition hover:text-white lg:hidden"
            onClick={onBack}
            type="button"
          >
            <ArrowLeft aria-hidden size={14} />
            All fighters
          </button>
          <h3 className="font-display text-2xl uppercase leading-none text-white sm:text-3xl">{fighter.displayName}</h3>
          <p className="mt-1.5 text-sm text-zinc-400">
            Record <span className="font-black text-white">{recordText(fighter)}</span>
            {fighter.gym ? ` · ${fighter.gym}` : ""}
            {fighter.publicVisibility ? "" : " · Hidden from public"}
          </p>
        </div>
        {fighter.publicVisibility ? (
          <Link
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/10 px-4 text-[0.62rem] font-black uppercase tracking-[0.14em] text-zinc-300 transition hover:border-red-500/40 hover:text-white"
            href={`/latayanology/fighters/${fighter.slug}`}
            target="_blank"
          >
            Public page
            <ExternalLink aria-hidden size={14} />
          </Link>
        ) : null}
      </div>

      {notice ? (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-100" role="status">
          {notice}
        </p>
      ) : null}

      <ProfileForm fighter={fighter} key={`${fighter.id}:${fighter.displayName}:${fighter.gym}`} onSaved={(message) => void handleSaved(message)} />

      <section className="rounded-[1.25rem] border border-white/10 bg-white/[0.02] p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.62rem] font-black uppercase tracking-[0.16em] text-zinc-400">
            Fights {bouts ? `(${bouts.length})` : ""}
          </p>
          {editing === "new" ? null : (
            <div className="text-[0.62rem] font-black tracking-[0.14em]">
              <button
                className={`${pillButtonClassName} border-[#FF1010]/50 bg-[#FF1010]/15 text-white hover:bg-[#FF1010]/25`}
                onClick={() => {
                  setNotice("");
                  setEditing("new");
                }}
                type="button"
              >
                <Plus aria-hidden size={14} />
                Add fight
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {editing === "new" ? (
            <BoutForm
              bout={null}
              events={events}
              fighter={fighter}
              fighters={fighters}
              onCancel={() => setEditing(null)}
              onSaved={(message) => void handleSaved(message)}
            />
          ) : null}

          {error ? (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-100">{error}</p>
          ) : null}
          {bouts === null ? <p className="py-6 text-center text-sm text-zinc-500">Loading fights…</p> : null}
          {bouts && bouts.length === 0 && !error ? (
            <p className="py-6 text-center text-sm text-zinc-500">No fights on record yet.</p>
          ) : null}

          {(bouts ?? []).map((bout) =>
            editing === bout.boutId ? (
              <BoutForm
                bout={bout}
                events={events}
                fighter={fighter}
                fighters={fighters}
                key={bout.boutId}
                onCancel={() => setEditing(null)}
                onSaved={(message) => void handleSaved(message)}
              />
            ) : (
              <div
                className="flex flex-wrap items-center gap-3 rounded-[1rem] border border-white/10 bg-black/20 px-3 py-3"
                key={bout.boutId}
              >
                <span
                  className={`inline-flex min-w-[4.5rem] justify-center rounded-full border px-3 py-1 text-[0.58rem] font-black uppercase tracking-[0.14em] ${RESULT_TONE[bout.result]}`}
                >
                  {BOUT_RESULT_LABELS[bout.result]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">
                    vs {bout.opponent?.displayName ?? "Opponent not set"}
                  </p>
                  <p className="truncate text-xs text-zinc-500">
                    {[bout.eventName, formatDate(bout.eventDate), bout.method, bout.round ? `R${bout.round}` : "", bout.timeRemaining]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="text-[0.6rem] font-black tracking-[0.14em]">
                  <button
                    className={`${pillButtonClassName} border-white/10 text-zinc-300 hover:border-red-500/40 hover:text-white`}
                    onClick={() => {
                      setNotice("");
                      setEditing(bout.boutId);
                    }}
                    type="button"
                  >
                    <Pencil aria-hidden size={13} />
                    Edit
                  </button>
                </div>
              </div>
            ),
          )}
        </div>
      </section>
    </div>
  );
}

export function AdminFightRecordEditor() {
  const [fighters, setFighters] = useState<AdminFighterRow[]>([]);
  const [events, setEvents] = useState<AdminEventOption[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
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
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return fighters;
    return fighters.filter((row) =>
      [row.displayName, row.nickname, row.gym, row.weightClass].join(" ").toLowerCase().includes(query),
    );
  }, [fighters, search]);

  const selected = fighters.find((row) => row.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <div className="rounded-[1.25rem] border border-white/10 bg-white/[0.02] px-3 py-3 text-sm text-zinc-400 sm:px-4">
        Pick a fighter to fix their details or their fights. Wins, losses and draws are counted from the fights, and every
        save shows on the public Latayanology pages straight away.
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-100">{error}</div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <div className={`min-w-0 space-y-3 ${selected ? "hidden lg:block" : ""}`}>
          <div className="flex gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">Search fighters</span>
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
              <input
                className="min-h-11 w-full rounded-full border border-white/10 bg-black/40 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-[#FF1010]/60"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name or gym"
                value={search}
              />
            </label>
            <button
              aria-label="Reload fighters"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 text-zinc-400 transition hover:text-white"
              onClick={() => void load()}
              type="button"
            >
              <RefreshCw aria-hidden size={15} />
            </button>
          </div>
          <p className="px-1 text-[0.58rem] font-black uppercase tracking-[0.16em] text-zinc-500">
            {loaded ? `${filtered.length} of ${fighters.length} fighters` : "Loading fighters…"}
          </p>
          <ul className="max-h-[36rem] space-y-1 overflow-y-auto pr-1">
            {filtered.map((row) => (
              <li key={row.id}>
                <button
                  className={`flex min-h-12 w-full items-center gap-3 rounded-[0.9rem] border px-3 py-2 text-left transition ${
                    row.id === selectedId
                      ? "border-[#FF1010]/50 bg-[#FF1010]/10"
                      : "border-transparent hover:border-white/10 hover:bg-white/[0.03]"
                  }`}
                  onClick={() => setSelectedId(row.id)}
                  type="button"
                >
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-bold text-white">{row.displayName}</span>
                    <span className="block truncate text-xs text-zinc-500">{row.gym || "No gym listed"}</span>
                  </span>
                  <span className="shrink-0 text-xs font-black tabular-nums text-zinc-300">{recordText(row)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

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
            <div className="grid min-h-[16rem] place-items-center rounded-[1.5rem] border border-dashed border-white/10 px-5 text-center text-sm text-zinc-500">
              Choose a fighter on the left to edit their record.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
