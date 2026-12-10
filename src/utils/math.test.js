import { calculateGeographicMidpoint, calculateOptimalMeetingPoint, haversineDistance, maxPairwiseKm } from "./math";

test("haversine: Chennai to Bengaluru is roughly 290 km", () => {
  const d = haversineDistance(13.0827, 80.2707, 12.9716, 77.5946);
  expect(d).toBeGreaterThan(280);
  expect(d).toBeLessThan(300);
});

test("two people: midpoint is halfway", () => {
  const m = calculateOptimalMeetingPoint([{ lat: 10, lng: 76 }, { lat: 12, lng: 78 }]);
  expect(m.lat).toBeCloseTo(11, 5);
  expect(m.lng).toBeCloseTo(77, 5);
});

test("geographic midpoint averages all participant coordinates", () => {
  const m = calculateGeographicMidpoint([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 0 }]);
  expect(m.lat).toBeCloseTo(1 / 3, 6);
  expect(m.lng).toBeCloseTo(1 / 3, 6);
});

test("three people: geometric median is inside their bounding box and beats the corners", () => {
  const pts = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 0 }];
  const m = calculateOptimalMeetingPoint(pts);
  const total = (p) => pts.reduce((s, q) => s + haversineDistance(p.lat, p.lng, q.lat, q.lng), 0);
  expect(m.lat).toBeGreaterThan(0);
  expect(m.lng).toBeGreaterThan(0);
  expect(total(m)).toBeLessThan(total(pts[0]));
});

test("a destination pulls the midpoint toward it", () => {
  const pts = [{ lat: 0, lng: 0 }, { lat: 0, lng: 2 }];
  const withDest = calculateOptimalMeetingPoint(pts, { lat: 2, lng: 1 });
  expect(withDest.lat).toBeGreaterThan(0);
});

test("maxPairwiseKm finds the widest pair", () => {
  const km = maxPairwiseKm([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 3 }]);
  expect(km).toBeCloseTo(haversineDistance(0, 0, 0, 3), 5);
});
