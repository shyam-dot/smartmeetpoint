import { routeDotFeatures } from "./routeDots";

test("creates visible dots along a route and includes its endpoints", () => {
  const dots = routeDotFeatures([[80, 13], [80.01, 13]], 100);
  expect(dots.length).toBeGreaterThan(5);
  expect(dots[0].geometry.coordinates).toEqual([80, 13]);
  expect(dots.at(-1).geometry.coordinates).toEqual([80.01, 13]);
  expect(dots.every((dot) => dot.geometry.type === "Point")).toBe(true);
});

test("returns no dot features for a malformed route", () => {
  expect(routeDotFeatures(null)).toEqual([]);
  expect(routeDotFeatures([[80, 13]])).toEqual([]);
});
