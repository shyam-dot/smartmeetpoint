// Routes API requests go through /api/routes so the Routes key remains server-side.
export const TRAVEL_MODES = {
  drive: { label: "Drive", api: "DRIVE", gmaps: "driving", verb: "driving" },
  transit: { label: "Transit", api: "TRANSIT", gmaps: "transit", verb: "by transit" },
  bike: { label: "Cycle", api: "BICYCLE", gmaps: "bicycling", verb: "cycling" },
  walk: { label: "Walk", api: "WALK", gmaps: "walking", verb: "walking" },
};

const seconds = (d) => (d ? parseInt(d, 10) : null); // API sends "1234s"

const post = async (body) => {
  let response;
  try {
    response = await fetch("/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the Routes service. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new Error("Routes API quota reached. Try again in a minute.");
    throw new Error(`Routes API error: ${data.error || `request failed (${response.status})`}`);
  }
  return data;
};

// Request limits: 625 elements per call, 100 for transit.
const chunkSize = (mode, origins) => Math.max(1, Math.floor((mode === "transit" ? 100 : 625) / origins));

/** Returns [{ originIndex, destinationIndex, durationSec, distanceM }] for every pair Google could route. */
export const computeRouteMatrix = async (origins, destinations, mode) => {
  const step = chunkSize(mode, origins.length);
  const jobs = [];
  for (let start = 0; start < destinations.length; start += step) {
    const slice = destinations.slice(start, start + step);
    jobs.push(
      post({ action: "matrix", origins, destinations: slice, mode }).then((rows) =>
        rows
          // proto3 JSON drops zero values, so a missing index means 0
          .filter((r) => r.condition === "ROUTE_EXISTS" && !(r.status && r.status.code))
          .map((r) => ({
            originIndex: r.originIndex ?? 0,
            destinationIndex: (r.destinationIndex ?? 0) + start,
            durationSec: seconds(r.duration),
            distanceM: r.distanceMeters ?? 0,
          }))
      )
    );
  }
  return (await Promise.all(jobs)).flat();
};

/** One route with its drawable path ([[lat, lng], ...]), or null if Google finds none. */
export const computeRoute = async (origin, destination, mode) => {
  const data = await post({ action: "route", origin, destination, mode });
  const route = data.routes && data.routes[0];
  if (!route) return null;
  return {
    durationSec: seconds(route.duration),
    distanceM: route.distanceMeters ?? 0,
    path: (route.polyline?.geoJsonLinestring?.coordinates || []).map(([lng, lat]) => ({ lat, lng })),
  };
};
