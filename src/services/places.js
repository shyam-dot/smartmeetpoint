// Places API (New) is called through /api/places so its API key stays server-side.
const ENDPOINT = "/api/places";

const explain = (message) => {
  if (/not enabled|PERMISSION_DENIED|REQUEST_DENIED|API_KEY|referer/i.test(message)) {
    return new Error('Google rejected the Places request. Check the Places API key and enable Places API (New).');
  }
  if (/RESOURCE_EXHAUSTED|quota|429/i.test(message)) {
    return new Error("Places API quota reached. Try again in a minute.");
  }
  return new Error(`Places lookup failed: ${message}`);
};

const request = async (body) => {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the Places service. Check your connection and try again.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw explain(data.error || `request failed (${response.status})`);
  return data;
};

const toPlace = (p) => ({
  id: p.id,
  name: p.displayName?.text || "Unnamed place",
  address: p.formattedAddress || "",
  lat: p.location.latitude,
  lng: p.location.longitude,
  rating: p.rating ?? null,
  ratingCount: p.userRatingCount ?? null,
  typeLabel: p.primaryTypeDisplayName?.text || "",
  url: p.googleMapsUri || "",
  status: p.businessStatus || "OPERATIONAL",
});

export const newSessionToken = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
};

export const fetchSuggestions = async (input, sessionToken) => {
  const { suggestions = [] } = await request({ action: "autocomplete", input, sessionToken });
  return suggestions.map((s) => ({
    key: s.placeId,
    main: s.mainText || s.text || "Place",
    secondary: s.secondaryText || "",
    prediction: { placeId: s.placeId },
  }));
};

export const placeFromPrediction = async (prediction, sessionToken) => {
  const p = await request({ action: "details", placeId: prediction.placeId, sessionToken });
  return p.place ? toPlace(p.place) : null;
};

export const findPlaceByText = async (query) => {
  const { places = [] } = await request({ action: "textSearch", textQuery: query });
  return places.length ? toPlace(places[0]) : null;
};

export const searchNearby = async ({ center, radius, types, max = 20 }) => {
  const { places = [] } = await request({ action: "nearby", center, radius, types, max });
  return places.map(toPlace).filter((p) => p.status === "OPERATIONAL");
};
