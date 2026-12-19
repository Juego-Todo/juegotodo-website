import assert from "node:assert/strict";
import test from "node:test";
import { buildOverviewTasks, describeAge, splitOverviewTasks, type OverviewSnapshot } from "../lib/admin/overview.ts";

const base: OverviewSnapshot = {
  membershipPayments: 0,
  membershipReviews: 2,
  licenseReviews: 0,
  ordersToVerify: 1,
  ordersToShip: 0,
  newInquiries: 3,
  fighterClaims: 0,
  totalMembers: 12,
  newMembers30d: 4,
  ordersThisMonth: 5,
  upcomingEvents: 1,
  nextEvent: null,
  fighters: 72,
  generatedAt: "2026-12-18T00:00:00.000Z",
};

test("open tasks come first, biggest queue first, with correct plurals", () => {
  const { open, clear, openTotal } = splitOverviewTasks(buildOverviewTasks(base));
  assert.deepEqual(open.map((task) => task.id), ["inquiries", "membership-reviews", "orders-verify"]);
  assert.equal(openTotal, 6);
  assert.equal(open[0].title, "3 new inquiries to answer");
  assert.equal(open[2].title, "1 shop payment to confirm");
  assert.equal(clear.length, 5);
});

test("low stock shows as a task that opens Inventory; older snapshots without it stay clear", () => {
  const { open } = splitOverviewTasks(buildOverviewTasks({ ...base, lowStock: 1 }));
  const stock = open.find((task) => task.id === "low-stock");
  assert.equal(stock?.title, "1 product low or sold out");
  assert.equal(stock?.href, "/profile?tab=shop&view=inventory");
  assert.equal(splitOverviewTasks(buildOverviewTasks(base)).open.some((task) => task.id === "low-stock"), false);
});

test("an empty queue is all clear", () => {
  const zero = { ...base, membershipReviews: 0, ordersToVerify: 0, newInquiries: 0 };
  const { open, openTotal } = splitOverviewTasks(buildOverviewTasks(zero));
  assert.equal(open.length, 0);
  assert.equal(openTotal, 0);
});

test("describeAge", () => {
  const at = Date.parse(base.generatedAt);
  assert.equal(describeAge(base.generatedAt, at + 10_000), "Updated just now");
  assert.equal(describeAge(base.generatedAt, at + 5 * 60_000), "Updated 5 min ago");
  assert.equal(describeAge(base.generatedAt, at + 2 * 3_600_000), "Updated 2 hr ago");
});
