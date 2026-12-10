import { computeRoute, computeRouteMatrix, TRAVEL_MODES } from "./routes";

const pt = (lat, lng) => ({ lat, lng });
const okJson = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
const failJson = (status, body) => Promise.resolve({ ok: false, status, json: () => Promise.resolve(body) });

afterEach(() => delete global.fetch);

test("matrix: sends [lon, lat], parses seconds, drops null pairs, asks for traffic only when driving", async () => {
  global.fetch = vi.fn(() =>
    okJson({
      sources_to_targets: [
        [{ distance: 4200, time: 905.4, source_index: 0, target_index: 0 }, { distance: null, time: null, source_index: 0, target_index: 1 }],
        [{ distance: 100, time: 60, source_index: 1, target_index: 0 }, { distance: 900, time: 120, source_index: 1, target_index: 1 }],
      ],
    })
  );
  const cells = await computeRouteMatrix([pt(13, 80), pt(13.1, 80.1)], [pt(13.2, 80.2), pt(13.3, 80.3)], "drive");
  expect(cells).toEqual([
    { originIndex: 0, destinationIndex: 0, durationSec: 905, distanceM: 4200 },
    { originIndex: 1, destinationIndex: 0, durationSec: 60, distanceM: 100 },
    { originIndex: 1, destinationIndex: 1, durationSec: 120, distanceM: 900 },
  ]);
  const [url, opts] = global.fetch.mock.calls[0];
  expect(url).toContain("/v1/routematrix");
  const body = JSON.parse(opts.body);
  expect(body.mode).toBe("drive");
  expect(body.traffic).toBe("approximated");
  expect(body.sources[0].location).toEqual([80, 13]);

  await computeRouteMatrix([pt(1, 1)], [pt(3, 3)], "walk");
  const walk = JSON.parse(global.fetch.mock.calls[1][1].body);
  expect(walk.mode).toBe("walk");
  expect(walk.traffic).toBeUndefined();
});

test("matrix: drops malformed or negative route measurements", async () => {
  global.fetch = vi.fn(() => okJson({
    sources_to_targets: [[
      { distance: 100, time: 60, source_index: 0, target_index: 0 },
      { distance: 100, time: "not-a-number", source_index: 0, target_index: 1 },
      { distance: 100, time: -1, source_index: 0, target_index: 2 },
      { distance: "invalid", time: 60, source_index: 0, target_index: 3 },
    ]],
  }));

  const cells = await computeRouteMatrix([pt(1, 1)], [pt(2, 2), pt(3, 3), pt(4, 4), pt(5, 5)], "walk");
  expect(cells).toEqual([{ originIndex: 0, destinationIndex: 0, durationSec: 60, distanceM: 100 }]);
});

test("matrix: very large requests are split under 1000 pairs and indexes re-based", async () => {
  global.fetch = vi.fn((_u, opts) => {
    const { targets } = JSON.parse(opts.body);
    return okJson({ sources_to_targets: [targets.map((_, i) => ({ distance: 1, time: 1, source_index: 0, target_index: i }))] });
  });
  const origins = Array.from({ length: 10 }, (_, i) => pt(i, i));
  const dests = Array.from({ length: 250 }, (_, i) => pt(i, i));
  const cells = await computeRouteMatrix(origins, dests, "drive");
  expect(global.fetch).toHaveBeenCalledTimes(3); // 100 targets x 10 sources = 1000 pairs per call
  expect(Math.max(...cells.map((c) => c.destinationIndex))).toBe(249);
});

test("offers exactly walking, cycling, motorcycle and car routing modes", () => {
  expect(Object.keys(TRAVEL_MODES)).toEqual(["walk", "cycle", "bike", "drive"]);
  expect(TRAVEL_MODES.walk.api).toBe("walk");
  expect(TRAVEL_MODES.cycle.api).toBe("bicycle");
  expect(TRAVEL_MODES.bike.api).toBe("motorcycle");
  expect(TRAVEL_MODES.drive.api).toBe("drive");
});

test("motorbike mode is labeled clearly and uses Geoapify motorcycle routing", async () => {
  expect(TRAVEL_MODES.bike.label).toBe("Bike");
  expect(TRAVEL_MODES.bike.api).toBe("motorcycle");
  global.fetch = vi.fn(() => okJson({ sources_to_targets: [[{ distance: 1200, time: 300, source_index: 0, target_index: 0 }]] }));
  await computeRouteMatrix([pt(13, 80)], [pt(13.1, 80.1)], "bike");
  expect(JSON.parse(global.fetch.mock.calls[0][1].body).mode).toBe("motorcycle");
});

test("errors are explained, never turned into fake numbers", async () => {
  global.fetch = vi.fn(() => failJson(401, { message: "bad key" }));
  await expect(computeRouteMatrix([pt(1, 1)], [pt(2, 2)], "drive")).rejects.toThrow(/rejected the API key/);
  global.fetch = vi.fn(() => failJson(429, {}));
  await expect(computeRouteMatrix([pt(1, 1)], [pt(2, 2)], "drive")).rejects.toThrow(/limit/);
  global.fetch = vi.fn(() => Promise.reject(new Error("offline")));
  await expect(computeRoute(pt(1, 1), pt(2, 2), "drive")).rejects.toThrow(/Could not reach/);
});

test("route: flattens MultiLineString [lon, lat] into {lat, lng}; null when no route", async () => {
  global.fetch = vi.fn(() =>
    okJson({
      features: [{ properties: { time: 120.4, distance: 900 }, geometry: { type: "MultiLineString", coordinates: [[[80.1, 13.1], [80.2, 13.2]]] } }],
    })
  );
  const r = await computeRoute(pt(13, 80), pt(13.3, 80.3), "walk");
  expect(r).toEqual({ durationSec: 120, distanceM: 900, path: [{ lat: 13.1, lng: 80.1 }, { lat: 13.2, lng: 80.2 }] });
  expect(global.fetch.mock.calls[0][0]).toContain("waypoints=13%2C80%7C13.3%2C80.3");
  global.fetch = vi.fn(() => okJson({ features: [{ properties: { time: 100, distance: 800 }, geometry: { type: "LineString", coordinates: [[80, 13], [80.3, 13.3]] } }] }));
  await computeRoute(pt(13, 80), pt(13.3, 80.3), "drive", { type: "short" });
  expect(global.fetch.mock.calls[0][0]).toContain("type=short");
  global.fetch = vi.fn(() => okJson({ features: [] }));
  expect(await computeRoute(pt(1, 1), pt(2, 2), "cycle")).toBeNull();
  global.fetch = vi.fn(() => failJson(400, { message: "no route" }));
  expect(await computeRoute(pt(1, 1), pt(2, 2), "cycle")).toBeNull();
});
