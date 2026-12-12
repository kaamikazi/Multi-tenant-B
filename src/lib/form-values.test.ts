import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWeekdays, pickOption } from "./form-values.ts";

const COLORS = { red: "Red", blue: "Blue" };

test("pickOption keeps a known option", () => {
  assert.equal(pickOption("blue", COLORS, "red"), "blue");
});

test("pickOption falls back for unknown, empty and non-string values", () => {
  for (const value of ["green", "", null, undefined, 1, ["blue"]]) {
    assert.equal(pickOption(value, COLORS, "red"), "red", String(value));
  }
});

test("pickOption ignores inherited property names", () => {
  // `"toString" in COLORS` is true, which is the bug this helper avoids.
  for (const value of ["toString", "constructor", "__proto__", "hasOwnProperty", "valueOf"]) {
    assert.equal(pickOption(value, COLORS, "red"), "red", value);
  }
});

test("parseWeekdays keeps whole days 1–7, once each, in order", () => {
  assert.deepEqual(parseWeekdays(["5", "1", "3", "1", " 7 "]), [1, 3, 5, 7]);
});

test("parseWeekdays drops out-of-range, fractional and non-numeric values", () => {
  assert.deepEqual(parseWeekdays(["0", "8", "1.5", "2e0", "", "mon", "-1", "02"]), []);
  assert.deepEqual(parseWeekdays([]), []);
});
