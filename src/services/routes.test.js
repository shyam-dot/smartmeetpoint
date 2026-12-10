import { computeRoute, computeRouteMatrix } from "./routes";

const pt = (lat, lng) => ({ lat, lng });
const okJson = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const failJson = (status, body) => Promise.resolve({ ok: false, status, json: () => Promise.resolve(body) });

afterEach(() => delete global.fetch);

test("matrix: parses seconds, treats missing indexes as 0, drops failed pairs, sends traffic-aware only for driving", async () => {
  global.fetch = vi.fn(() =>
    okJson([
      { condition: "ROUTE_EXISTS", duration: "905s", distanceMeters: 4200 }, // indexes omitted => 0,0
      { originIndex: 1, condition: "ROUTE_EXISTS", duration: "60s" },
      { destinationIndex: 1, condition: "ROUTE_NOT_FOUND" },
    ])
  );
  const cells = await computeRouteMatrix([pt(1, 1), pt(2, 2)], [pt(3, 3), pt(4, 4)], "drive");
  expect(cells).toEqual([
    { originIndex: 0, destinationIndex: 0, durationSec: 905, distanceM: 4200 },
    { originIndex: 1, destinationIndex: 0, durationSec: 60, distanceM: 0 },
  ]);
  const body = JSON.parse(global.fetch.mock.calls[0][1].body);
  expect(body).toMatchObject({ action: "matrix", mode: "drive" });

  await computeRouteMatrix([pt(1, 1)], [pt(3, 3)], "walk");
  const walk = JSON.parse(global.fetch.mock.calls[1][1].body);
  expect(walk).toMatchObject({ action: "matrix", mode: "walk" });
});

test("matrix: transit requests are split to stay under 100 elements and indexes are re-based", async () => {
  global.fetch = vi.fn((_url, opts) => {
    const n = JSON.parse(opts.body).destinations.length;
    return okJson(Array.from({ length: n }, (_, i) => ({ originIndex: 0, destinationIndex: i, condition: "ROUTE_EXISTS", duration: "1s" })));
  });
  const origins = Array.from({ length: 10 }, (_, i) => pt(i, i));
  const dests = Array.from({ length: 25 }, (_, i) => pt(i, i));
  const cells = await computeRouteMatrix(origins, dests, "transit");
  expect(global.fetch).toHaveBeenCalledTimes(3); // 10 destinations per call = 100 elements
  expect(Math.max(...cells.map((c) => c.destinationIndex))).toBe(24);
});

test("errors are explained, never swallowed into fake numbers", async () => {
  global.fetch = vi.fn(() => failJson(502, { error: "denied" }));
  await expect(computeRouteMatrix([pt(1, 1)], [pt(2, 2)], "drive")).rejects.toThrow(/Routes API error: denied/);
  global.fetch = vi.fn(() => Promise.reject(new Error("offline")));
  await expect(computeRoute(pt(1, 1), pt(2, 2), "drive")).rejects.toThrow(/Could not reach/);
});

test("route: converts GeoJSON [lng, lat] into {lat, lng} and returns null when there is no route", async () => {
  global.fetch = vi.fn(() =>
    okJson({ routes: [{ duration: "120s", distanceMeters: 900, polyline: { geoJsonLinestring: { coordinates: [[80.1, 13.1], [80.2, 13.2]] } } }] })
  );
  const r = await computeRoute(pt(13, 80), pt(13.3, 80.3), "walk");
  expect(r).toEqual({ durationSec: 120, distanceM: 900, path: [{ lat: 13.1, lng: 80.1 }, { lat: 13.2, lng: 80.2 }] });
  global.fetch = vi.fn(() => okJson({}));
  expect(await computeRoute(pt(1, 1), pt(2, 2), "transit")).toBeNull();
});
