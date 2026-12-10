import { CATEGORIES, findMeetingSpots } from "./finder";
import * as places from "./places";
import * as routes from "./routes";

vi.mock("./places");
vi.mock("./routes", async () => { const actual = await vi.importActual("./routes"); return { ...actual, computeRoute: vi.fn(), computeRouteMatrix: vi.fn() }; });

const people = [
  { name: "A", lat: 13.0, lng: 80.0 },
  { name: "B", lat: 13.2, lng: 80.2 },
];
const venue = (id) => ({ id, name: id, lat: 13.1, lng: 80.1, rating: 4 });
const cell = (o, d, t) => ({ originIndex: o, destinationIndex: d, durationSec: t, distanceM: t * 10 });

beforeEach(() => vi.resetAllMocks());

test("ranks venues using the matrix Geoapify returned", async () => {
  places.searchNearby.mockResolvedValue([venue("v1"), venue("v2"), venue("v3")]);
  routes.computeRouteMatrix.mockResolvedValue([
    cell(0, 0, 600), cell(1, 0, 3000), // v1: total 3600, longest 3000
    cell(0, 1, 1800), cell(1, 1, 1800), // v2: total 3600, longest 1800
    cell(0, 2, 2000), cell(1, 2, 2000), // v3: total 4000
  ]);
  const r = await findMeetingSpots({ participants: people, mode: "drive", category: "cafe" });
  expect(r.bestFair.venue.id).toBe("v2");
  expect(r.bestTotal.venue.id).toBe("v2"); // tie on total, v2 has the shorter longest trip
  expect(places.searchNearby).toHaveBeenCalledTimes(1);
  expect(places.searchNearby.mock.calls[0][0].categories).toContain("catering.cafe");
});

test("searches within exactly 5 km of the meeting midpoint", async () => {
  places.searchNearby.mockResolvedValue([venue("v1"), venue("v2"), venue("v3")]);
  const finalDestination = { id: "destination", name: "Mall", lat: 14, lng: 81 };
  routes.computeRoute
    .mockResolvedValueOnce({ durationSec: 900, distanceM: 5000, path: [people[0], { lat: 13.2, lng: 80.2 }] })
    .mockResolvedValueOnce({ durationSec: 1200, distanceM: 7000, path: [people[1], { lat: 13.4, lng: 80.4 }] });
  routes.computeRouteMatrix.mockResolvedValue([cell(0, 0, 1), cell(1, 0, 1), cell(0, 1, 2), cell(1, 1, 2)]);
  const result = await findMeetingSpots({ participants: people, destination: finalDestination, mode: "drive", category: "park" });
  expect(places.searchNearby).toHaveBeenCalledTimes(1);
  expect(places.searchNearby.mock.calls[0][0].radius).toBe(5000);
  expect(places.searchNearby.mock.calls[0][0].center).toEqual(result.center);
  expect(result.center).toEqual({ lat: 13.2, lng: 80.2 });
  expect(result.directRoutes.map((route) => route.durationSec)).toEqual([900, 1200]);
  expect(routes.computeRoute).toHaveBeenCalledTimes(2);
  expect(routes.computeRoute.mock.invocationCallOrder[1]).toBeLessThan(places.searchNearby.mock.invocationCallOrder[0]);
});

test("reuses venues when only the travel mode changed", async () => {
  places.searchNearby.mockResolvedValue([venue("v1"), venue("v2"), venue("v3")]);
  routes.computeRouteMatrix.mockResolvedValue([cell(0, 0, 1), cell(1, 0, 1)]);
  const first = await findMeetingSpots({ participants: people, mode: "drive", category: "cafe" });
  await findMeetingSpots({ participants: people, mode: "walk", category: "cafe", reuse: { key: first.key, venues: first.venues, radius: first.radius } });
  expect(places.searchNearby).toHaveBeenCalledTimes(1);
  expect(routes.computeRouteMatrix.mock.calls[1][2]).toBe("walk");
});

test("says so when nothing is found nearby", async () => {
  places.searchNearby.mockResolvedValue([]);
  await expect(findMeetingSpots({ participants: people, mode: "drive", category: "park" })).rejects.toThrow(/No parks found/);
});

test("supports turf and other hangout categories with Geoapify place types", async () => {
  places.searchNearby.mockResolvedValue([venue("v1"), venue("v2"), venue("v3")]);
  routes.computeRouteMatrix.mockResolvedValue([cell(0, 0, 1), cell(1, 0, 1)]);
  await findMeetingSpots({ participants: people, mode: "bike", category: "turf" });
  expect(places.searchNearby.mock.calls[0][0].categories).toEqual(CATEGORIES.turf.categories);
  expect(CATEGORIES.movies.categories).toContain("entertainment.cinema");
  expect(CATEGORIES.arcade.categories).toContain("entertainment.bowling_alley");
  expect(CATEGORIES.mall.categories).toContain("commercial.shopping_mall");
});

test("None returns the midpoint of each person's route to the destination", async () => {
  routes.computeRouteMatrix.mockResolvedValue([cell(0, 0, 600), cell(1, 0, 900)]);
  const destination = { id: "later", name: "Later", lat: 14, lng: 81 };
  routes.computeRoute
    .mockResolvedValueOnce({ path: [people[0], { lat: 13.2, lng: 80.2 }] })
    .mockResolvedValueOnce({ path: [people[1], { lat: 13.4, lng: 80.4 }] });
  const r = await findMeetingSpots({ participants: people, destination, mode: "drive", category: "none" });
  expect(places.searchNearby).not.toHaveBeenCalled();
  expect(r.center.lat).toBeCloseTo(13.2, 6);
  expect(r.center.lng).toBeCloseTo(80.2, 6);
  expect(r.scored).toHaveLength(1);
  expect(r.bestTotal.venue.name).toBe("Shared-route meeting midpoint");
  expect(r.bestTotal.venue.address).toBe("13.200000, 80.200000");
  expect(routes.computeRouteMatrix.mock.calls[0][1]).toEqual([r.bestTotal.venue]);
});

test("says so when the mode has no routes for anyone", async () => {
  places.searchNearby.mockResolvedValue([venue("v1"), venue("v2"), venue("v3")]);
  routes.computeRouteMatrix.mockResolvedValue([]);
  await expect(findMeetingSpots({ participants: people, mode: "cycle", category: "cafe" })).rejects.toThrow(/cycling routes/);
});

test("refuses people more than 500 km apart without calling the API", async () => {
  const far = [{ lat: 13, lng: 80 }, { lat: 28.6, lng: 77.2 }];
  await expect(findMeetingSpots({ participants: far, mode: "drive", category: "cafe" })).rejects.toThrow(/km apart/);
  expect(places.searchNearby).not.toHaveBeenCalled();
});
