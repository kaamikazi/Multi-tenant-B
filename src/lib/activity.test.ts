import { test } from "node:test";
import assert from "node:assert/strict";
import { actorLabel, asCategory, categoryOf, encodeCursor, olderThanFilter, parseCursor, relativeTime } from "./activity.ts";

const ID = "3f2b6c1e-8a4d-4c2e-9b1a-0d5e7f9a1b2c";

test("cursors round-trip Postgres timestamps with microseconds", () => {
  const row = { created_at: "2026-11-05T10:20:30.123456+00:00", id: ID };
  assert.deepEqual(parseCursor(encodeCursor(row)), { createdAt: row.created_at, id: ID });
  assert.equal(
    olderThanFilter({ createdAt: row.created_at, id: ID }),
    `created_at.lt."2026-11-05T10:20:30.123456+00:00",and(created_at.eq."2026-11-05T10:20:30.123456+00:00",id.lt.${ID})`,
  );
});

test("anything that could inject into the PostgREST filter is rejected", () => {
  for (const bad of [
    undefined,
    ["2026-11-05T10:20:30Z~" + ID],
    "",
    "nonsense",
    `2026-11-05T10:20:30Z~${ID}~extra`,
    `2026-11-05T10:20:30Z),tenant_id.neq.x~${ID}`,
    `2026-11-05T10:20:30Z~${ID},id.gt.0`,
    `2026-11-05T10:20:30Z"~${ID}`,
    `2026-11-05~${ID}`,
    `2026-11-05T10:20:30Z~not-a-uuid`,
  ]) {
    assert.equal(parseCursor(bad), null, String(bad));
  }
});

test("categories fall back to all and map subjects", () => {
  assert.equal(asCategory("team"), "team");
  assert.equal(asCategory("constructor"), "all");
  assert.equal(asCategory(undefined), "all");
  assert.equal(categoryOf("invitation"), "team");
  assert.equal(categoryOf("workspace"), "workspace");
  assert.equal(categoryOf("lead"), "leads");
  assert.equal(categoryOf("unknown"), null);
});

test("actor labels prefer the current name, then the name at the time, then how it happened", () => {
  const names = new Map([[ID, "Ana Admin"]]);
  assert.equal(actorLabel({ actor_id: ID, metadata: { actor_name: "Old Name" } }, names), "Ana Admin");
  assert.equal(actorLabel({ actor_id: ID, metadata: {} }, names, ID), "You");
  assert.equal(actorLabel({ actor_id: null, metadata: { via: "booking_page" } }, names), "Booking page");
  assert.equal(actorLabel({ actor_id: null, metadata: { via: "system" } }, names), "System");
  assert.equal(actorLabel({ actor_id: null, metadata: { actor_name: "Max" } }, names), "Max (former teammate)");
  assert.equal(actorLabel({ actor_id: null, metadata: null }, names), "System");
});

test("relative timestamps", () => {
  const now = Date.parse("2026-11-05T12:00:00Z");
  assert.equal(relativeTime("2026-11-05T11:59:40Z", now), "just now");
  assert.equal(relativeTime("2026-11-05T11:55:00Z", now), "5 minutes ago");
  assert.equal(relativeTime("2026-11-05T09:00:00Z", now), "3 hours ago");
  assert.equal(relativeTime("2026-11-04T11:00:00Z", now), "yesterday");
  assert.equal(relativeTime("2026-11-02T12:00:00Z", now), "3 days ago");
  assert.equal(relativeTime("2026-10-01T12:00:00Z", now), "Oct 1, 2026");
});
