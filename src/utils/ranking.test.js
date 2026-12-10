import { fairnessScore, rankVenues } from "./ranking";

const cell = (o, d, durationSec, distanceM = 1000) => ({ originIndex: o, destinationIndex: d, durationSec, distanceM });

test("fairnessScore: equal trips are 100, lopsided trips are low", () => {
  expect(fairnessScore([600, 600, 600])).toBe(100);
  expect(fairnessScore([600, 1800])).toBe(50);
  expect(fairnessScore([300, 3600])).toBeLessThan(20);
  expect(fairnessScore([600])).toBe(100);
});

test("rankVenues picks min combined time and min longest trip separately", () => {
  const venues = [{ id: "A" }, { id: "B" }, { id: "C" }];
  // A: 10+50=60 total, longest 50 | B: 30+35=65 total, longest 35 | C: 40+40=80, longest 40
  const cells = [cell(0, 0, 600), cell(1, 0, 3000), cell(0, 1, 1800), cell(1, 1, 2100), cell(0, 2, 2400), cell(1, 2, 2400)];
  const r = rankVenues(venues, cells, 2);
  expect(r.bestTotal.venue.id).toBe("A");
  expect(r.bestFair.venue.id).toBe("B");
  expect(r.byTotal.map((s) => s.venue.id)).toEqual(["A", "B", "C"]);
  expect(r.byFair.map((s) => s.venue.id)).toEqual(["B", "C", "A"]);
  expect(r.bestTotal.totalSec).toBe(3600);
  expect(r.bestFair.longestSec).toBe(2100);
});

test("rankVenues drops venues with a missing route and counts them", () => {
  const venues = [{ id: "A" }, { id: "B" }];
  const cells = [cell(0, 0, 600), cell(1, 0, 700), cell(0, 1, 100)]; // B has no route for person 1
  const r = rankVenues(venues, cells, 2);
  expect(r.scored).toHaveLength(1);
  expect(r.skipped).toBe(1);
  expect(r.bestTotal.venue.id).toBe("A");
});

test("rankVenues returns nulls when nothing is reachable", () => {
  const r = rankVenues([{ id: "A" }], [], 2);
  expect(r.bestTotal).toBeNull();
  expect(r.skipped).toBe(1);
});

test("ties on time are broken by the other metric, then rating", () => {
  const venues = [{ id: "A", rating: 4 }, { id: "B", rating: 4.8 }];
  const cells = [cell(0, 0, 600), cell(1, 0, 600), cell(0, 1, 600), cell(1, 1, 600)];
  expect(rankVenues(venues, cells, 2).bestTotal.venue.id).toBe("B");
});
