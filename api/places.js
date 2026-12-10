const BASE = "https://places.googleapis.com/v1";
const DETAILS_FIELDS = "id,displayName,formattedAddress,location";
const VENUE_FIELDS = `${DETAILS_FIELDS},rating,userRatingCount,googleMapsUri,primaryTypeDisplayName,businessStatus`;

const sameOrigin = (req) => {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
};

const fail = (res, status, message) => res.status(status).json({ error: message });

module.exports = async (req, res) => {
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");
  if (!sameOrigin(req)) return fail(res, 403, "Request origin is not allowed");
  const key = process.env.PLACES_API_KEY;
  if (!key) return fail(res, 503, "Places API is not configured on the server");

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const headers = { "X-Goog-Api-Key": key };
  let url;
  let init = { method: "GET", headers };

  if (body.action === "autocomplete") {
    if (typeof body.input !== "string" || body.input.trim().length < 2 || body.input.length > 200) {
      return fail(res, 400, "Enter a search of 2 to 200 characters");
    }
    url = `${BASE}/places:autocomplete`;
    init = { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ input: body.input.trim(), ...(body.sessionToken ? { sessionToken: String(body.sessionToken).slice(0, 100) } : {}) }) };
  } else if (body.action === "details") {
    if (typeof body.placeId !== "string" || body.placeId.length > 200) return fail(res, 400, "A valid place ID is required");
    url = `${BASE}/places/${encodeURIComponent(body.placeId)}${body.sessionToken ? `?sessionToken=${encodeURIComponent(String(body.sessionToken).slice(0, 100))}` : ""}`;
    headers["X-Goog-FieldMask"] = DETAILS_FIELDS;
  } else if (body.action === "textSearch") {
    if (typeof body.textQuery !== "string" || body.textQuery.trim().length < 2 || body.textQuery.length > 200) return fail(res, 400, "Enter a search of 2 to 200 characters");
    url = `${BASE}/places:searchText`;
    init = { method: "POST", headers: { ...headers, "Content-Type": "application/json", "X-Goog-FieldMask": `places.${DETAILS_FIELDS}` }, body: JSON.stringify({ textQuery: body.textQuery.trim(), maxResultCount: 1 }) };
  } else if (body.action === "nearby") {
    const { center, radius, types, max } = body;
    if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng) || !Number.isFinite(radius) || radius <= 0 || radius > 50000 || !Array.isArray(types) || types.length < 1 || types.length > 5) {
      return fail(res, 400, "Invalid nearby search parameters");
    }
    url = `${BASE}/places:searchNearby`;
    init = {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json", "X-Goog-FieldMask": `places.${VENUE_FIELDS}` },
      body: JSON.stringify({
        locationRestriction: { circle: { center: { latitude: center.lat, longitude: center.lng }, radius }, },
        includedTypes: types.slice(0, 5),
        maxResultCount: Math.max(1, Math.min(20, Number(max) || 20)),
        rankPreference: "POPULARITY",
      }),
    };
  } else {
    return fail(res, 400, "Unknown Places action");
  }

  try {
    const google = await fetch(url, init);
    const data = await google.json().catch(() => ({}));
    if (!google.ok) return fail(res, google.status === 429 ? 429 : 502, data.error?.message || "Places service request failed");
    if (body.action === "autocomplete") {
      return res.status(200).json({
        suggestions: (data.suggestions || []).filter((s) => s.placePrediction).map((s) => ({
          placeId: s.placePrediction.placeId,
          text: s.placePrediction.text?.text || "",
          mainText: s.placePrediction.structuredFormat?.mainText?.text || "",
          secondaryText: s.placePrediction.structuredFormat?.secondaryText?.text || "",
        })),
      });
    }
    if (body.action === "details") return res.status(200).json({ place: data });
    return res.status(200).json(data);
  } catch {
    return fail(res, 502, "Could not reach the Google Places API");
  }
};
