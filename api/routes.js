const BASE = "https://routes.googleapis.com";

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
const validPoint = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
const waypoint = (p) => ({ waypoint: { location: { latLng: { latitude: p.lat, longitude: p.lng } } } });
const modes = { drive: "DRIVE", transit: "TRANSIT", bike: "BICYCLE", walk: "WALK" };

module.exports = async (req, res) => {
  if (req.method !== "POST") return fail(res, 405, "Method not allowed");
  if (!sameOrigin(req)) return fail(res, 403, "Request origin is not allowed");
  const key = process.env.ROUTES_API_KEY;
  if (!key) return fail(res, 503, "Routes API is not configured on the server");

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const mode = modes[body.mode];
  if (!mode) return fail(res, 400, "Invalid travel mode");

  let path;
  let payload;
  let fieldMask;
  if (body.action === "matrix") {
    const { origins, destinations } = body;
    if (!Array.isArray(origins) || origins.length < 1 || origins.length > 10 || !Array.isArray(destinations) || destinations.length < 1 || destinations.length > 12 || !origins.every(validPoint) || !destinations.every(validPoint)) {
      return fail(res, 400, "Invalid route matrix points");
    }
    if (mode === "TRANSIT" && origins.length * destinations.length > 100) return fail(res, 400, "Transit matrix is too large");
    path = "/distanceMatrix/v2:computeRouteMatrix";
    payload = { origins: origins.map(waypoint), destinations: destinations.map(waypoint), travelMode: mode, ...(mode === "DRIVE" ? { routingPreference: "TRAFFIC_AWARE" } : {}) };
    fieldMask = "originIndex,destinationIndex,duration,distanceMeters,status,condition";
  } else if (body.action === "route") {
    if (!validPoint(body.origin) || !validPoint(body.destination)) return fail(res, 400, "Invalid route points");
    path = "/directions/v2:computeRoutes";
    payload = { origin: waypoint(body.origin), destination: waypoint(body.destination), travelMode: mode, ...(mode === "DRIVE" ? { routingPreference: "TRAFFIC_AWARE" } : {}), polylineEncoding: "GEO_JSON_LINESTRING" };
    fieldMask = "routes.duration,routes.distanceMeters,routes.polyline.geoJsonLinestring";
  } else {
    return fail(res, 400, "Unknown Routes action");
  }

  try {
    const google = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": fieldMask },
      body: JSON.stringify(payload),
    });
    const data = await google.json().catch(() => ({}));
    if (!google.ok) return fail(res, google.status === 429 ? 429 : 502, data.error?.message || "Routes service request failed");
    return res.status(200).json(data);
  } catch {
    return fail(res, 502, "Could not reach the Google Routes API");
  }
};
