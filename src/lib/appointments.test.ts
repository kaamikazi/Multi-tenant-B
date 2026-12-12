import { test } from "node:test";
import assert from "node:assert/strict";
import { dayKey, zonedTimeToUtc } from "./appointments.ts";

const iso = (d: Date | null) => d?.toISOString() ?? null;

test("zonedTimeToUtc converts wall-clock time in a zone to UTC", () => {
  assert.equal(iso(zonedTimeToUtc("2026-12-12", "10:30", "UTC")), "2026-12-12T10:30:00.000Z");
  assert.equal(iso(zonedTimeToUtc("2026-12-12", "10:30", "Asia/Dhaka")), "2026-12-12T04:30:00.000Z");
  assert.equal(iso(zonedTimeToUtc("2026-01-15", "09:00", "America/New_York")), "2026-01-15T14:00:00.000Z");
  assert.equal(iso(zonedTimeToUtc("2026-07-15", "09:00", "America/New_York")), "2026-07-15T13:00:00.000Z");
});

test("zonedTimeToUtc resolves times next to a DST change", () => {
  // Europe/London moves to BST at 01:00 UTC on 2026-03-29.
  assert.equal(iso(zonedTimeToUtc("2026-03-29", "00:30", "Europe/London")), "2026-03-29T00:30:00.000Z");
  assert.equal(iso(zonedTimeToUtc("2026-03-29", "03:00", "Europe/London")), "2026-03-29T02:00:00.000Z");
  // And back to GMT at 01:00 UTC on 2026-10-25.
  assert.equal(iso(zonedTimeToUtc("2026-10-25", "12:00", "Europe/London")), "2026-10-25T12:00:00.000Z");
});

test("zonedTimeToUtc accepts leap days", () => {
  assert.equal(iso(zonedTimeToUtc("2028-02-29", "12:00", "UTC")), "2028-02-29T12:00:00.000Z");
});

test("zonedTimeToUtc rejects dates that don't exist instead of rolling them over", () => {
  for (const date of ["2026-02-29", "2026-02-31", "2026-04-31", "2026-13-01", "2026-00-10", "2026-01-00", "2026-01-32"]) {
    assert.equal(zonedTimeToUtc(date, "10:00", "UTC"), null, date);
  }
});

test("zonedTimeToUtc rejects impossible times and malformed input", () => {
  for (const time of ["24:00", "23:60", "99:99", "9:00", "10:00:00", ""]) {
    assert.equal(zonedTimeToUtc("2026-12-12", time, "UTC"), null, time);
  }
  for (const date of ["12/12/2026", "2026-1-5", "", "2026-12-12T10:00"]) {
    assert.equal(zonedTimeToUtc(date, "10:00", "UTC"), null, date);
  }
});

test("dayKey groups an instant by the calendar day in the zone", () => {
  assert.equal(dayKey("2026-12-11T20:00:00Z", "Asia/Dhaka"), "2026-12-12");
  assert.equal(dayKey("2026-12-11T20:00:00Z", "America/Los_Angeles"), "2026-12-11");
});
