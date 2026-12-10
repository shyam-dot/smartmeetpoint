import { searchNearby } from "./places";
import { computeRoute, computeRouteMatrix, TRAVEL_MODES } from "./routes";
import { calculateGeographicMidpoint, calculateOptimalMeetingPoint, haversineDistance, maxPairwiseKm } from "../utils/math";
import { rankVenues } from "../utils/ranking";

export const MAX_SPREAD_KM = 500;
export const MAX_CANDIDATES = 12; // each candidate costs one route-matrix element per person

export const CATEGORIES = {
  none: { label: "None", noun: "midpoint", categories: [] },
  cafe: { label: "Cafés", noun: "cafés", categories: ["catering.cafe"] },
  restaurant: { label: "Restaurants", noun: "restaurants", categories: ["catering.restaurant"] },
  park: { label: "Parks", noun: "parks", categories: ["leisure.park"] },
  attraction: { label: "Attractions", noun: "attractions", categories: ["tourism.sights", "tourism.attraction", "entertainment.museum"] },
  turf: { label: "Turf & sports", noun: "turf or sports venues", categories: ["sport.pitch", "sport.sports_centre", "sport.sports_hall"] },
  movies: { label: "Movies & theatre", noun: "cinemas or theatres", categories: ["entertainment.cinema", "entertainment.culture.theatre"] },
  arcade: { label: "Arcades & bowling", noun: "arcades or bowling alleys", categories: ["entertainment.amusement_arcade", "entertainment.bowling_alley"] },
  mall: { label: "Malls", noun: "shopping malls", categories: ["commercial.shopping_mall"] },
  adventure: { label: "Adventure parks", noun: "adventure parks", categories: ["entertainment.activity_park", "entertainment.activity_park.climbing", "entertainment.activity_park.trampoline"] },
};

const halfwayAlong = (path) => {
  if (!Array.isArray(path) || path.length < 2) return null;
  const segments = [];
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const length = haversineDistance(path[i - 1].lat, path[i - 1].lng, path[i].lat, path[i].lng);
    segments.push(length);
    total += length;
  }
  if (!total) return path[0];
  let remaining = total / 2;
  for (let i = 0; i < segments.length; i += 1) {
    if (remaining <= segments[i]) {
      const fraction = remaining / segments[i];
      return {
        lat: path[i].lat + (path[i + 1].lat - path[i].lat) * fraction,
        lng: path[i].lng + (path[i + 1].lng - path[i].lng) * fraction,
      };
    }
    remaining -= segments[i];
  }
  return path[path.length - 1];
};

const midpointOfDestinationRoutes = async (participants, destination, mode) => {
  const routeResults = await Promise.allSettled(participants.map((person) => computeRoute(person, destination, mode)));
  const directRoutes = routeResults.map((result) => result.status === "fulfilled" ? result.value : null);
  const halfwayPoints = directRoutes.filter((route) => route?.path?.length > 1).map((route) => halfwayAlong(route.path)).filter(Boolean);
  return {
    center: halfwayPoints.length ? calculateGeographicMidpoint(halfwayPoints) : calculateOptimalMeetingPoint(participants, destination),
    directRoutes,
  };
};

/**
 * 1. If a final destination is set, route each person to it and find the shared route midpoint; otherwise use the participant midpoint.
 * 2. Geoapify Places finds candidate venues around it.
 * 3. Geoapify Routing gives each person's real travel time to every candidate.
 * 4. Rank: least combined time, and least longest journey (fairest).
 *
 * `reuse` ({ key, venues }) skips step 2 when only the travel mode changed.
 */
export const findMeetingSpots = async ({ participants, destination, mode, category, reuse, onStage = () => {} }) => {
  const spread = maxPairwiseKm(participants);
  if (spread > MAX_SPREAD_KM) {
    throw new Error(`These places are ${Math.round(spread)} km apart. Meeting spots only work within ${MAX_SPREAD_KM} km.`);
  }

  const midpointOnly = category === "none";
  onStage("midpoint");
  const routePlan = destination ? await midpointOfDestinationRoutes(participants, destination, mode) : null;
  const center = routePlan?.center ?? (midpointOnly ? calculateGeographicMidpoint(participants) : calculateOptimalMeetingPoint(participants));
  const directRoutes = routePlan?.directRoutes ?? [];
  const key = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}|${category}`;
  let venues = reuse && reuse.key === key ? reuse.venues : null;
  let radius = reuse && reuse.key === key ? reuse.radius : null;

  if (midpointOnly) {
    venues = [{
      id: "exact-midpoint",
      name: destination ? "Shared-route meeting midpoint" : "Exact group midpoint",
      address: `${center.lat.toFixed(6)}, ${center.lng.toFixed(6)}`,
      lat: center.lat,
      lng: center.lng,
      rating: null,
      ratingCount: null,
      typeLabel: destination ? "Midpoint of everyone's route to the destination" : "Average of everyone's starting coordinates",
      url: "",
    }];
    radius = 0;
  } else if (!venues) {
    onStage("venues");
    const { categories, noun } = CATEGORIES[category];
    // Search a predictable 5 km around the meeting midpoint for every place type.
    radius = 5000;
    venues = await searchNearby({ center, radius, categories, max: 20 });
    if (!venues.length) {
      throw new Error(`No ${noun} found near the midpoint. Try another place type.`);
    }
    venues = venues.slice(0, MAX_CANDIDATES);
  }

  onStage("routes");
  const cells = await computeRouteMatrix(participants, venues, mode);
  const ranking = rankVenues(venues, cells, participants.length);
  if (!ranking.bestTotal) {
    throw new Error(
      mode === "drive"
        ? "Couldn't find routes from everyone to these places."
        : `No ${TRAVEL_MODES[mode].label.toLowerCase()} routes found for everyone. Try driving, or check that every starting point is in a covered area.`
    );
  }

  return { key, center, radius, venues, directRoutes, ...ranking };
};

const TRIP_CATEGORIES = ["tourism.sights", "tourism.attraction", "entertainment.museum", "entertainment.zoo", "entertainment.theme_park", "entertainment.cinema", "entertainment.culture.theatre", "entertainment.amusement_arcade", "entertainment.bowling_alley", "entertainment.activity_park", "sport.pitch", "sport.sports_centre", "commercial.shopping_mall", "national_park", "beach"];

// Places to visit within 50 km of the meeting area, nearest first (for choosing a shared destination).
export const fetchTripIdeas = async (center) => {
  const places = await searchNearby({ center, radius: 50000, categories: TRIP_CATEGORIES, max: 8 });
  return places;
};
