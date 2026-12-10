// Geoapify Routing + Route Matrix. Real travel times only.
import { call } from "./geoapify";

export const TRAVEL_MODES = {
  drive: { label: "Drive", api: "drive", gmaps: "driving", verb: "driving", traffic: true },
  transit: { label: "Transit", api: "approximated_transit", gmaps: "transit", verb: "by transit", note: "Transit times are approximated from OpenStreetMap transit data." },
  bike: { label: "Bike", api: "bicycle", gmaps: "bicycling", verb: "cycling" },
  walk: { label: "Walk", api: "walk", gmaps: "walking", verb: "walking" },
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
          .filter((c) => c && c.time != null) // null means no route for that pair
          .map((c) => ({
            originIndex: c.source_index,
            destinationIndex: c.target_index + start,
            durationSec: Math.round(c.time),
            distanceM: Math.round(c.distance ?? 0),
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
