// Tests for the pure Notion → trip transform. Run with: node --test scripts/
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTripFromNotion } from "./build-from-notion.mjs";

const base = { title: "Test", travellers: [], countries: { Taiwan: {} }, always: [], before: [] };

function dayPage(id, date, color = "") {
  return {
    id,
    properties: {
      Name: { title: [] },
      Date: { date: { start: date } },
      Country: { select: { name: "Taiwan" } },
      Color: { rich_text: color ? [{ plain_text: color }] : [] },
    },
  };
}

test("a day without a color keeps the color of the line that brought you there", () => {
  const trip = buildTripFromNotion(base, [
    dayPage("c", "2027-01-03"),
    dayPage("a", "2027-01-01", "#F37021"),
    dayPage("b", "2027-01-02"),
    dayPage("d", "2027-01-04", "#5B6770"),
  ], [], []);
  assert.deepEqual(trip.days.map((day) => day.color), ["#F37021", "#F37021", "#F37021", "#5B6770"]);
});

test("days before the first colored day stay without a color", () => {
  const trip = buildTripFromNotion(base, [dayPage("a", "2027-01-01"), dayPage("b", "2027-01-02", "#0070BD")], [], []);
  assert.equal(trip.days[0].color, undefined);
  assert.equal(trip.days[1].color, "#0070BD");
});
