/**
 * Validation helpers for the admin fight-record editor.
 * Kept free of app imports so node:test can load it directly.
 */

export const BOUT_RESULTS = ["win", "loss", "draw", "no_contest", ""] as const;
export type BoutResult = (typeof BOUT_RESULTS)[number];

export const BOUT_CATEGORIES = ["", "amateur", "pro", "female", "minor"] as const;
export type BoutCategory = (typeof BOUT_CATEGORIES)[number];

export const BOUT_RESULT_LABELS: Record<BoutResult, string> = {
  win: "Win",
  loss: "Loss",
  draw: "Draw",
  no_contest: "No contest",
  "": "Not set",
};

export function isBoutResult(value: unknown): value is BoutResult {
  return typeof value === "string" && (BOUT_RESULTS as readonly string[]).includes(value);
}

export function isBoutCategory(value: unknown): value is BoutCategory {
  return typeof value === "string" && (BOUT_CATEGORIES as readonly string[]).includes(value);
}

/** The opponent's result is always the mirror of the fighter's result. */
export function mirrorResult(result: BoutResult): BoutResult {
  if (result === "win") return "loss";
  if (result === "loss") return "win";
  return result;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function cleanText(value: unknown, max: number) {
  if (typeof value !== "string") return undefined;
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export type FighterProfilePatch = {
  display_name?: string;
  nickname?: string;
  gym?: string;
  hometown?: string;
  height?: string;
  weight_class?: string;
  public_visibility?: boolean;
};

/** Pick and clean the editable fighter fields. Returns an error for an empty name. */
export function parseFighterPatch(body: unknown): { patch: FighterProfilePatch } | { error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const patch: FighterProfilePatch = {};
  const fields: Array<[keyof FighterProfilePatch, string, number]> = [
    ["display_name", "displayName", 120],
    ["nickname", "nickname", 80],
    ["gym", "gym", 120],
    ["hometown", "hometown", 120],
    ["height", "height", 40],
    ["weight_class", "weightClass", 80],
  ];
  for (const [column, key, max] of fields) {
    const value = cleanText(input[key], max);
    if (value !== undefined) (patch as Record<string, unknown>)[column] = value;
  }
  if (patch.display_name !== undefined && !patch.display_name) {
    return { error: "Fighter name cannot be empty." };
  }
  if (typeof input.publicVisibility === "boolean") {
    patch.public_visibility = input.publicVisibility;
  }
  if (Object.keys(patch).length === 0) return { error: "Nothing to update." };
  return { patch };
}

export type BoutFieldsPatch = {
  method?: string;
  round?: string;
  time_remaining?: string;
  category?: BoutCategory;
  division?: string;
  bout_label?: string;
};

export type BoutEditInput = {
  fighterId: string;
  result?: BoutResult;
  opponentId?: string;
  eventId?: string;
  fields: BoutFieldsPatch;
};

/** Parse a bout edit. `fighterId` is the fighter whose page the admin is editing. */
export function parseBoutEdit(body: unknown, { requireOpponent }: { requireOpponent: boolean }):
  | { input: BoutEditInput }
  | { error: string } {
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (!isUuid(raw.fighterId)) return { error: "Choose the fighter this fight belongs to." };

  const input: BoutEditInput = { fighterId: raw.fighterId, fields: {} };

  if (raw.result !== undefined) {
    if (!isBoutResult(raw.result)) return { error: "Result must be win, loss, draw, no contest or not set." };
    input.result = raw.result;
  }
  if (raw.opponentId !== undefined && raw.opponentId !== "") {
    if (!isUuid(raw.opponentId)) return { error: "Choose a valid opponent." };
    if (raw.opponentId === raw.fighterId) return { error: "A fighter cannot fight themselves." };
    input.opponentId = raw.opponentId;
  }
  if (requireOpponent && !input.opponentId) return { error: "Choose an opponent." };
  if (raw.eventId !== undefined && raw.eventId !== "") {
    if (!isUuid(raw.eventId)) return { error: "Choose a valid event." };
    input.eventId = raw.eventId;
  }

  const textFields: Array<[keyof BoutFieldsPatch, string, number]> = [
    ["method", "method", 80],
    ["round", "round", 20],
    ["time_remaining", "timeRemaining", 20],
    ["division", "division", 80],
    ["bout_label", "boutLabel", 120],
  ];
  for (const [column, key, max] of textFields) {
    const value = cleanText(raw[key], max);
    if (value !== undefined) (input.fields as Record<string, unknown>)[column] = value;
  }
  if (raw.category !== undefined) {
    if (!isBoutCategory(raw.category)) return { error: "Choose a valid category." };
    input.fields.category = raw.category;
  }
  return { input };
}

export type NewEventInput = { name: string; eventDate: string | null; venue: string };

export function parseNewEvent(raw: unknown): NewEventInput | { error: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const name = cleanText(record.name, 160) ?? "";
  if (!name) return { error: "Give the new event a name." };
  const date = cleanText(record.eventDate, 10) ?? "";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Event date must look like 2026-12-31." };
  return { name, eventDate: date || null, venue: cleanText(record.venue, 160) ?? "" };
}

export function recordLine(wins: number, losses: number, draws: number) {
  return `${wins}-${losses}-${draws}`;
}
