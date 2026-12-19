import assert from "node:assert/strict";
import test from "node:test";
import {
  availableQuantity,
  describeShortfall,
  parseInventoryAdjustment,
  stockShortfalls,
  stockStatus,
  type InventoryLevel,
} from "../lib/commerce/inventory.ts";

const level = (slug: string, onHand: number, unlimited = false, lowStockAt = 5): InventoryLevel => ({
  slug,
  onHand,
  unlimited,
  lowStockAt,
});

test("stock status: sold out, low, in stock and unlimited", () => {
  assert.equal(stockStatus(level("a", 0)), "sold_out");
  assert.equal(stockStatus(level("a", 5)), "low");
  assert.equal(stockStatus(level("a", 6)), "in_stock");
  assert.equal(stockStatus(level("a", 0, true)), "unlimited");
  assert.equal(stockStatus(undefined), "unlimited");
});

test("available quantity is null when there is no limit", () => {
  assert.equal(availableQuantity(level("a", 3)), 3);
  assert.equal(availableQuantity(level("a", 0, true)), null);
  assert.equal(availableQuantity(undefined), null);
});

test("shortfalls add up repeated lines of the same product", () => {
  const levels = new Map([
    ["gloves", level("gloves", 3)],
    ["ebook", level("ebook", 0, true)],
  ]);
  assert.deepEqual(stockShortfalls([{ productSlug: "gloves", quantity: 3 }], levels), []);
  const over = stockShortfalls(
    [
      { productSlug: "gloves", quantity: 2, name: "Gloves" },
      { productSlug: "gloves", quantity: 2, name: "Gloves" },
      { productSlug: "ebook", quantity: 50 },
      { productSlug: "untracked", quantity: 99 },
    ],
    levels,
  );
  assert.deepEqual(over, [{ slug: "gloves", name: "Gloves", wanted: 4, available: 3 }]);
});

test("shortfall messages read naturally", () => {
  assert.equal(describeShortfall({ name: "Gloves", available: 0 }), "Gloves is sold out.");
  assert.match(describeShortfall({ name: "Gloves", available: 2 }), /^Only 2 Gloves left\./);
});

test("adjustments must be whole, non-zero and match their reason", () => {
  assert.deepEqual(parseInventoryAdjustment({ slug: "gloves", delta: 10, reason: "restock", note: " Delivery " }), {
    ok: true,
    slug: "gloves",
    delta: 10,
    reason: "restock",
    note: "Delivery",
  });
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: -1, reason: "restock" }).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: 2, reason: "damaged" }).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: 0, reason: "correction" }).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: 1.5, reason: "correction" }).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: 1, reason: "sale" }).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "", delta: 1, reason: "restock" }).ok, false);
  assert.equal(parseInventoryAdjustment(null).ok, false);
  assert.equal(parseInventoryAdjustment({ slug: "gloves", delta: -3, reason: "correction" }).ok, true);
});
