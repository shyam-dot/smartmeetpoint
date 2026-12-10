import { searchNearby } from "./places";
import { computeRouteMatrix, TRAVEL_MODES } from "./routes";
import { calculateOptimalMeetingPoint, maxPairwiseKm } from "../utils/math";
import { rankVenues } from "../utils/ranking";

export const MAX_SPREAD_KM = 500;
export const MAX_CANDIDATES = 12; // each candidate costs one route-matrix element per person

export const CATEGORIES = {
  cafe: { label: "Cafés", noun: "café", types: ["cafe", "coffee_shop"] },
  restaurant: { label: "Restaurants", noun: "restaurant", types: ["restaurant"] },
  park: { label: "Parks", noun: "park", types: ["park", "garden"] },
  attraction: { label: "Attractions", noun: "attraction", types: ["tourist_attraction", "museum", "art_gallery"] },
};

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * 1. Geographic midpoint (of everyone, plus the final destination if set) → where to look.
 * 2. Google Places finds candidate venues around it.
 * 3. Google Routes gives each person's real travel time to every candidate.
 * 4. Rank: least combined time, and least longest journey (fairest).
 *
 * `reuse` ({ key, venues }) skips step 2 when only the travel mode changed.
 */
export const findMeetingSpots = async ({ participants, destination, mode, category, reuse, onStage = () => {} }) => {
  const spread = maxPairwiseKm(participants);
  if (spread > MAX_SPREAD_KM) {
    throw new Error(`These places are ${Math.round(spread)} km apart. Meeting spots only work within ${MAX_SPREAD_KM} km.`);
  }

  const center = calculateOptimalMeetingPoint(participants, destination);
  const key = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}|${category}`;
  let venues = reuse && reuse.key === key ? reuse.venues : null;
  let radius = reuse && reuse.key === key ? reuse.radius : null;

  if (!venues) {
    onStage("venues");
    const { types, noun } = CATEGORIES[category];
    radius = clamp(spread * 1000 * 0.15, 1500, 10000);
    venues = await searchNearby({ center, radius, types, max: 20 });
    if (venues.length < 3) {
      radius = Math.min(radius * 3, 50000);
      venues = await searchNearby({ center, radius, types, max: 20 });
    }
    if (!venues.length) {
      throw new Error(`No ${noun}s found near the midpoint. Try another place type.`);
    }
    venues = venues.slice(0, MAX_CANDIDATES);
  }

  onStage("routes");
  const cells = await computeRouteMatrix(participants, venues, mode);
  const ranking = rankVenues(venues, cells, participants.length);
  if (!ranking.bestTotal) {
    throw new Error(
      mode === "drive"
        ? "Google couldn't find routes from everyone to these places."
        : `No ${TRAVEL_MODES[mode].label.toLowerCase()} routes found for everyone. Try driving, or check that every starting point is in a covered area.`
    );
  }

  return { key, center, radius, venues, ...ranking };
};

const TRIP_TYPES = ["tourist_attraction", "museum", "park", "national_park", "zoo", "amusement_park"];

// Popular places to visit within 50 km of the meeting area (for choosing a shared destination).
export const fetchTripIdeas = async (center) => {
  const places = await searchNearby({ center, radius: 50000, types: TRIP_TYPES, max: 12 });
  return places.slice(0, 8);
};
