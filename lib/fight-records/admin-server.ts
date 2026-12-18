import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mirrorResult,
  type BoutEditInput,
  type BoutResult,
  type FighterProfilePatch,
  type NewEventInput,
} from "@/lib/fight-records/admin-edit";

export type AdminFighterRow = {
  id: string;
  slug: string;
  displayName: string;
  nickname: string;
  gym: string;
  hometown: string;
  height: string;
  weightClass: string;
  publicVisibility: boolean;
  claimStatus: string;
  wins: number;
  losses: number;
  draws: number;
  noContests: number;
};

export type AdminEventOption = {
  id: string;
  name: string;
  eventDate: string | null;
  venue: string;
};

export type AdminBoutRow = {
  boutId: string;
  eventId: string;
  eventName: string;
  eventDate: string | null;
  boutOrder: number;
  boutLabel: string;
  category: string;
  division: string;
  method: string;
  round: string;
  timeRemaining: string;
  result: BoutResult;
  corner: string;
  opponent: { id: string; slug: string; displayName: string } | null;
};

type Client = SupabaseClient;

function str(value: unknown) {
  return typeof value === "string" ? value : "";
}

export async function listAdminFighters(client: Client) {
  const [{ data: fighters, error }, { data: records }, { data: events }] = await Promise.all([
    client
      .from("fighters")
      .select("id, slug, display_name, nickname, gym, hometown, height, weight_class, public_visibility, claim_status")
      .order("display_name"),
    client.from("fighter_records").select("fighter_id, wins, losses, draws, no_contests"),
    client.from("events").select("id, name, event_date, venue").order("event_date", { ascending: false }),
  ]);
  if (error) throw new Error(error.message);

  const byId = new Map((records ?? []).map((row) => [row.fighter_id as string, row]));
  const rows: AdminFighterRow[] = (fighters ?? []).map((row) => {
    const record = byId.get(row.id);
    return {
      id: row.id,
      slug: row.slug,
      displayName: str(row.display_name),
      nickname: str(row.nickname),
      gym: str(row.gym),
      hometown: str(row.hometown),
      height: str(row.height),
      weightClass: str(row.weight_class),
      publicVisibility: Boolean(row.public_visibility),
      claimStatus: str(row.claim_status),
      wins: Number(record?.wins ?? 0),
      losses: Number(record?.losses ?? 0),
      draws: Number(record?.draws ?? 0),
      noContests: Number(record?.no_contests ?? 0),
    };
  });
  const eventOptions: AdminEventOption[] = (events ?? []).map((row) => ({
    id: row.id,
    name: str(row.name),
    eventDate: row.event_date ?? null,
    venue: str(row.venue),
  }));
  return { fighters: rows, events: eventOptions };
}

export async function getAdminFighterBouts(client: Client, fighterId: string): Promise<AdminBoutRow[]> {
  const { data: participation, error } = await client
    .from("bout_participants")
    .select("bout_id, corner, result, bouts(*, events(id, name, event_date))")
    .eq("fighter_id", fighterId);
  if (error) throw new Error(error.message);

  const boutIds = (participation ?? []).map((row) => row.bout_id as string);
  const { data: peers } = boutIds.length
    ? await client
        .from("bout_participants")
        .select("bout_id, fighter_id, fighters:fighter_id(id, slug, display_name)")
        .in("bout_id", boutIds)
        .neq("fighter_id", fighterId)
    : { data: [] as Array<Record<string, unknown>> };
  const opponentByBout = new Map<string, { id: string; slug: string; displayName: string }>();
  for (const peer of peers ?? []) {
    const embedded = (Array.isArray(peer.fighters) ? peer.fighters[0] : peer.fighters) as
      | { id: string; slug: string; display_name: string }
      | null;
    if (embedded) {
      opponentByBout.set(String(peer.bout_id), {
        id: embedded.id,
        slug: embedded.slug,
        displayName: embedded.display_name,
      });
    }
  }

  return (participation ?? [])
    .map((row) => {
      const bout = (Array.isArray(row.bouts) ? row.bouts[0] : row.bouts) as Record<string, unknown> | null;
      if (!bout) return null;
      const event = (Array.isArray(bout.events) ? bout.events[0] : bout.events) as
        | { id: string; name: string; event_date: string | null }
        | null;
      return {
        boutId: String(bout.id),
        eventId: String(bout.event_id),
        eventName: event?.name ?? "",
        eventDate: event?.event_date ?? null,
        boutOrder: Number(bout.bout_order ?? 0),
        boutLabel: str(bout.bout_label),
        category: str(bout.category),
        division: str(bout.division),
        method: str(bout.method),
        round: str(bout.round),
        timeRemaining: str(bout.time_remaining),
        result: (str(row.result) as BoutResult) || "",
        corner: str(row.corner),
        opponent: opponentByBout.get(String(bout.id)) ?? null,
      } satisfies AdminBoutRow;
    })
    .filter((row): row is AdminBoutRow => Boolean(row))
    .sort((a, b) => String(b.eventDate || "").localeCompare(String(a.eventDate || "")) || b.boutOrder - a.boutOrder);
}

export async function updateAdminFighter(client: Client, fighterId: string, patch: FighterProfilePatch) {
  const { data, error } = await client
    .from("fighters")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", fighterId)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Fighter not found.");
}

async function nextBoutOrder(client: Client, eventId: string) {
  const { data } = await client
    .from("bouts")
    .select("bout_order")
    .eq("event_id", eventId)
    .order("bout_order", { ascending: false })
    .limit(1);
  return Number(data?.[0]?.bout_order ?? 0) + 1;
}

async function assertFightersExist(client: Client, ids: string[]) {
  const { data, error } = await client.from("fighters").select("id").in("id", ids);
  if (error) throw new Error(error.message);
  if ((data ?? []).length !== new Set(ids).size) throw new Error("Fighter not found.");
}

async function resolveEventId(client: Client, eventId: string | undefined, newEvent: NewEventInput | null) {
  if (newEvent) {
    const { data, error } = await client
      .from("events")
      .insert({
        name: newEvent.name,
        event_date: newEvent.eventDate,
        venue: newEvent.venue,
        source_key: `manual:${randomUUID()}`,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return data.id as string;
  }
  if (!eventId) throw new Error("Choose an event or add a new one.");
  const { data } = await client.from("events").select("id").eq("id", eventId).maybeSingle();
  if (!data) throw new Error("Event not found.");
  return eventId;
}

export async function createAdminBout(client: Client, input: BoutEditInput, newEvent: NewEventInput | null) {
  if (!input.opponentId) throw new Error("Choose an opponent.");
  await assertFightersExist(client, [input.fighterId, input.opponentId]);
  const eventId = await resolveEventId(client, input.eventId, newEvent);
  const result = input.result ?? "";

  const { data: bout, error } = await client
    .from("bouts")
    .insert({
      event_id: eventId,
      bout_order: await nextBoutOrder(client, eventId),
      source_key: `manual:${randomUUID()}`,
      ...input.fields,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  const { error: participantError } = await client.from("bout_participants").insert([
    { bout_id: bout.id, fighter_id: input.fighterId, corner: "red", result },
    { bout_id: bout.id, fighter_id: input.opponentId, corner: "blue", result: mirrorResult(result) },
  ]);
  if (participantError) {
    await client.from("bouts").delete().eq("id", bout.id);
    throw new Error(participantError.message);
  }
  return bout.id as string;
}

export async function updateAdminBout(client: Client, boutId: string, input: BoutEditInput) {
  const { data: participants, error } = await client
    .from("bout_participants")
    .select("id, fighter_id, corner, result")
    .eq("bout_id", boutId);
  if (error) throw new Error(error.message);
  const mine = (participants ?? []).find((row) => row.fighter_id === input.fighterId);
  if (!mine) throw new Error("This fight does not belong to that fighter.");
  const theirs = (participants ?? []).find((row) => row.fighter_id !== input.fighterId) ?? null;

  const boutPatch: Record<string, unknown> = { ...input.fields };
  if (input.eventId) {
    const { data: current } = await client.from("bouts").select("event_id").eq("id", boutId).maybeSingle();
    if (current && current.event_id !== input.eventId) {
      await resolveEventId(client, input.eventId, null);
      boutPatch.event_id = input.eventId;
      boutPatch.bout_order = await nextBoutOrder(client, input.eventId);
    }
  }
  if (Object.keys(boutPatch).length > 0) {
    const { error: boutError } = await client
      .from("bouts")
      .update({ ...boutPatch, updated_at: new Date().toISOString() })
      .eq("id", boutId);
    if (boutError) throw new Error(boutError.message);
  }

  const now = new Date().toISOString();
  const result = input.result ?? (mine.result as BoutResult);
  if (input.result !== undefined) {
    const { error: resultError } = await client
      .from("bout_participants")
      .update({ result, updated_at: now })
      .eq("id", mine.id);
    if (resultError) throw new Error(resultError.message);
  }

  if (input.opponentId && input.opponentId !== theirs?.fighter_id) {
    await assertFightersExist(client, [input.opponentId]);
    if (theirs) {
      const { error: swapError } = await client
        .from("bout_participants")
        .update({ fighter_id: input.opponentId, result: mirrorResult(result), updated_at: now })
        .eq("id", theirs.id);
      if (swapError) throw new Error(swapError.message);
    } else {
      const { error: insertError } = await client.from("bout_participants").insert({
        bout_id: boutId,
        fighter_id: input.opponentId,
        corner: mine.corner === "red" ? "blue" : "red",
        result: mirrorResult(result),
      });
      if (insertError) throw new Error(insertError.message);
    }
  } else if (theirs && input.result !== undefined) {
    const { error: mirrorError } = await client
      .from("bout_participants")
      .update({ result: mirrorResult(result), updated_at: now })
      .eq("id", theirs.id);
    if (mirrorError) throw new Error(mirrorError.message);
  }
}

export async function deleteAdminBout(client: Client, boutId: string, fighterId: string) {
  const { data: mine } = await client
    .from("bout_participants")
    .select("id")
    .eq("bout_id", boutId)
    .eq("fighter_id", fighterId)
    .maybeSingle();
  if (!mine) throw new Error("This fight does not belong to that fighter.");
  const { error } = await client.from("bouts").delete().eq("id", boutId);
  if (error) throw new Error(error.message);
}
