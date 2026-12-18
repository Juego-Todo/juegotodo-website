import assert from "node:assert/strict";
import test from "node:test";
import { mirrorResult, parseBoutEdit, parseFighterPatch, parseNewEvent } from "../lib/fight-records/admin-edit.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("mirrorResult flips wins and losses only", () => {
  assert.equal(mirrorResult("win"), "loss");
  assert.equal(mirrorResult("loss"), "win");
  assert.equal(mirrorResult("draw"), "draw");
  assert.equal(mirrorResult("no_contest"), "no_contest");
  assert.equal(mirrorResult(""), "");
});

test("parseBoutEdit validates fighter, opponent and result", () => {
  assert.ok("error" in parseBoutEdit({}, { requireOpponent: false }));
  assert.ok("error" in parseBoutEdit({ fighterId: A }, { requireOpponent: true }));
  assert.ok("error" in parseBoutEdit({ fighterId: A, opponentId: A }, { requireOpponent: true }));
  assert.ok("error" in parseBoutEdit({ fighterId: A, opponentId: B, result: "knockout" }, { requireOpponent: true }));
  assert.ok("error" in parseBoutEdit({ fighterId: A, category: "heavy" }, { requireOpponent: false }));

  const ok = parseBoutEdit(
    { fighterId: A, opponentId: B, result: "win", method: "  KO  ", round: "2", eventId: "", category: "pro" },
    { requireOpponent: true },
  );
  assert.ok("input" in ok);
  assert.equal(ok.input.result, "win");
  assert.equal(ok.input.opponentId, B);
  assert.equal(ok.input.eventId, undefined);
  assert.deepEqual(ok.input.fields, { method: "KO", round: "2", category: "pro" });
});

test("parseFighterPatch keeps editable fields and rejects empty names", () => {
  assert.ok("error" in parseFighterPatch({ displayName: "   " }));
  assert.ok("error" in parseFighterPatch({ email: "x" }));
  const ok = parseFighterPatch({ displayName: " Juan  Dela Cruz ", gym: "", publicVisibility: false, user_id: B });
  assert.ok("patch" in ok);
  assert.deepEqual(ok.patch, { display_name: "Juan Dela Cruz", gym: "", public_visibility: false });
});

test("parseNewEvent requires a name and an ISO date", () => {
  assert.equal(parseNewEvent(undefined), null);
  assert.ok(parseNewEvent({ name: "" }) && "error" in (parseNewEvent({ name: "" }) as object));
  assert.ok("error" in (parseNewEvent({ name: "JT 9", eventDate: "12/31/2026" }) as object));
  assert.deepEqual(parseNewEvent({ name: "JT 9", eventDate: "2026-12-31", venue: "Manila" }), {
    name: "JT 9",
    eventDate: "2026-12-31",
    venue: "Manila",
  });
});
