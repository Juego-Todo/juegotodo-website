import assert from "node:assert/strict";
import test from "node:test";
import {
  countryCode,
  detectDevice,
  isLikelyBot,
  manilaDay,
  normalizeTrackedPath,
  referrerHost,
} from "../lib/analytics/page-view.ts";

test("only public pages are counted, without query strings", () => {
  assert.equal(normalizeTrackedPath("/shop?utm_source=fb#top"), "/shop");
  assert.equal(normalizeTrackedPath("/"), "/");
  assert.equal(normalizeTrackedPath("/shop/"), "/shop");
  assert.equal(normalizeTrackedPath("/admin"), null);
  assert.equal(normalizeTrackedPath("/admin/inquiries"), null);
  assert.equal(normalizeTrackedPath("/profile?tab=shop"), null);
  assert.equal(normalizeTrackedPath("/api/track"), null);
  assert.equal(normalizeTrackedPath("/administrator-guide"), "/administrator-guide");
  assert.equal(normalizeTrackedPath("//evil.example"), null);
  assert.equal(normalizeTrackedPath("https://example.com"), null);
  assert.equal(normalizeTrackedPath(`/${"a".repeat(250)}`), null);
  assert.equal(normalizeTrackedPath(42), null);
});

test("bots and empty user agents are skipped", () => {
  assert.equal(isLikelyBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(isLikelyBot("facebookexternalhit/1.1"), true);
  assert.equal(isLikelyBot(""), true);
  assert.equal(isLikelyBot(null), true);
  assert.equal(isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1"), false);
});

test("device type", () => {
  assert.equal(detectDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile Safari"), "mobile");
  assert.equal(detectDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari"), "mobile");
  assert.equal(detectDevice("Mozilla/5.0 (iPad; CPU OS 17_0) Safari"), "tablet");
  assert.equal(detectDevice("Mozilla/5.0 (Linux; Android 14; SM-X710) Safari"), "tablet");
  assert.equal(detectDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120"), "desktop");
});

test("referrer keeps only outside sites", () => {
  assert.equal(referrerHost("https://www.facebook.com/some/post?x=1", "juegotodo.org"), "facebook.com");
  assert.equal(referrerHost("https://juegotodo.org/shop", "juegotodo.org"), null);
  assert.equal(referrerHost("https://www.juegotodo.org/", "juegotodo.org"), null);
  assert.equal(referrerHost("", "juegotodo.org"), null);
  assert.equal(referrerHost("not a url", "juegotodo.org"), null);
});

test("days follow Philippine time", () => {
  assert.equal(manilaDay(new Date("2026-12-18T16:30:00Z")), "2026-12-19");
  assert.equal(manilaDay(new Date("2026-12-18T15:59:00Z")), "2026-12-18");
});

test("country code", () => {
  assert.equal(countryCode("PH"), "PH");
  assert.equal(countryCode("ph"), null);
  assert.equal(countryCode(null), null);
});
