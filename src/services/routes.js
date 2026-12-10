// Geoapify Routing + Route Matrix. Real travel times only.
import { call } from "./geoapify";

export const TRAVEL_MODES = {
  walk: { label: "Walking", api: "walk", gmaps: "walking", verb: "walking" },
  cycle: { label: "Cycling", api: "bicycle", gmaps: "bicycling", verb: "cycling" },
  bike: { label: "Bike", api: "motorcycle", gmaps: "two-wheeler", verb: "by motorcycle" },
  drive: { label: "Car", api: "drive", gmaps: "driving", verb: "by car", traffic: true },
};

const extras = (mode) => (TRAVEL_MODES[mode].traffic ? { traffic: "approximated" } : {});
const loc = (p) => ({ location: [p.lng, p.lat] }); // Geoapify matrix wants [lon, lat]

// A matrix call may hold 1000 pairs.
const chunkSize = (origins) => Math.max(1, Math.floor(1000 / origins));

/** Returns [{ originIndex, destinationIndex, durationSec, distanceM }] for every pair Geoapify could route. */
export const computeRouteMatrix = async (origins, destinations, mode) => {
  const step = chunkSize(origins.length);
  const jobs = [];
  for (let start = 0; start < destinations.length; start += step) {
    const slice = destinations.slice(start, start + step);
    jobs.push(
      call("/v1/routematrix", {
        body: { mode: TRAVEL_MODES[mode].api, sources: origins.map(loc), targets: slice.map(loc), ...extras(mode) },
      }).then((data) =>
        (data.sources_to_targets || [])
          .flat()
          .filter((c) => {
            const time = Number(c?.time);
            const distance = c?.distance == null ? 0 : Number(c.distance);
            return c?.time != null
              && Number.isInteger(c.source_index) && c.source_index >= 0 && c.source_index < origins.length
              && Number.isInteger(c?.target_index) && c.target_index >= 0 && c.target_index < slice.length
              && Number.isFinite(time) && time >= 0
              && Number.isFinite(distance) && distance >= 0;
          }) // Ignore unavailable or malformed API cells; missing routes are handled by venue ranking.
          .map((c) => ({
            originIndex: c.source_index,
            destinationIndex: c.target_index + start,
            durationSec: Math.round(Number(c.time)),
            distanceM: Math.round(c.distance == null ? 0 : Number(c.distance)),
          }))
      )
    );
  }
  return (await Promise.all(jobs)).flat();
};

/** One route with its drawable path ([{lat, lng}]), or null if Geoapify finds none. */
export const computeRoute = async (origin, destination, mode, { type = "balanced" } = {}) => {
  let data;
  try {
    data = await call("/v1/routing", {
      params: { waypoints: `${origin.lat},${origin.lng}|${destination.lat},${destination.lng}`, mode: TRAVEL_MODES[mode].api, type, ...extras(mode) },
    });
  } catch (e) {
    if (/could not handle/i.test(e.message)) return null; // e.g. no route between these points in this mode
    throw e;
  }
  const feature = data.features && data.features[0];
  if (!feature) return null;
  const lines = feature.geometry.type === "MultiLineString" ? feature.geometry.coordinates : [feature.geometry.coordinates];
  return {
    durationSec: Math.round(feature.properties.time),
    distanceM: Math.round(feature.properties.distance),
    path: lines.flat().map(([lng, lat]) => ({ lat, lng })),
  };
};
