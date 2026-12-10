// Geoapify Address Autocomplete + Places APIs.
import { call, labelFromCategories } from "./geoapify";

const toPlace = (p) => ({
  id: p.place_id || `${p.lat},${p.lon}`,
  name: p.name || p.address_line1 || p.formatted || "Unnamed place",
  address: p.formatted || [p.address_line1, p.address_line2].filter(Boolean).join(", "),
  lat: p.lat,
  lng: p.lon,
  rating: null, // OpenStreetMap data has no ratings
  ratingCount: null,
  typeLabel: labelFromCategories(p.categories),
  url: "",
});

export const fetchSuggestions = async (text, bias) => {
  const params = { text, format: "json", limit: 6 };
  if (bias) params.bias = `proximity:${bias.lng},${bias.lat}`;
  const data = await call("/v1/geocode/autocomplete", { params });
  return (data.results || [])
    .filter((r) => r.lat != null && r.lon != null)
    .map((r, i) => ({
      key: r.place_id || `${i}-${r.lat},${r.lon}`,
      main: r.name || r.address_line1 || r.formatted,
      secondary: r.name ? r.address_line2 || r.formatted : r.address_line2 || "",
      place: toPlace(r),
    }));
};

// Used when someone presses Enter on text with no suggestion picked.
export const findPlaceByText = async (text, bias) => {
  const found = await fetchSuggestions(text, bias);
  return found.length ? found[0].place : null;
};

export const searchNearby = async ({ center, radius, categories, max = 20 }) => {
  const data = await call("/v2/places", {
    params: {
      categories: categories.join(","),
      filter: `circle:${center.lng},${center.lat},${Math.round(radius)}`,
      bias: `proximity:${center.lng},${center.lat}`,
      limit: Math.min(max * 2, 60), // many OSM places have no name; over-fetch, then drop them
    },
  });
  const seen = new Set();
  return (data.features || [])
    .map((f) => f.properties)
    .filter((p) => p.name && p.lat != null && !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
    .slice(0, max)
    .map(toPlace);
};
